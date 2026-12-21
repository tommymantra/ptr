import calendar, json
from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from django.contrib.auth import authenticate, login, logout
from django.contrib.auth.decorators import login_required
from django.db import IntegrityError, transaction
from django.db.models import Sum, Q
from django.http import HttpResponseRedirect, JsonResponse
from django.shortcuts import render
from django.urls import reverse
from django.utils import timezone

# custom helper function
from .utils import calculate_todays_ptr
from .models import Day, Entry, Profile, User


# validate & store time zone (sent from JS) in Django session
def set_timezone(request):

    if request.method == "POST":

        # retrieve time zone sent by JS
        timezone_name = request.POST.get("timezone")

        try:
            # try to create time zone object & check if identifier is valid
            ZoneInfo(timezone_name)

            # store time zone in user's Django session
            request.session["django_timezone"] = timezone_name

            # return success response
            return JsonResponse({"status": "success"})

        # except if time zone is invalid or unrecognized, return error response
        except (ZoneInfoNotFoundError, TypeError, ValueError):
            return JsonResponse({"error": "Invalid timezone"}, status=400)

    # if not POST request, return error response
    return JsonResponse({"error": "POST request required"}, status=405)

def index(request):

    # if user logged in, redirect to home, else render index page
    user = request.user
    if user.is_authenticated:
        return HttpResponseRedirect(reverse ("home"))
    else:
        return render(request, "ptr/index.html")


@login_required
def setup(request):

    if request.method == "POST":

        # get user's form data from setup.html
        user = request.user
        values = request.POST["values-setup"]
        goals = request.POST["goals-setup"]
        expectations = request.POST["expectations-setup"]

        # if fields not empty, create user's profile with that data & redirect to home
        if values != "" and goals != "" and expectations != "":
            Profile.objects.create(
                user = user,
                values = values,
                goals = goals,
                expectations = expectations
            )
            return HttpResponseRedirect(reverse ("home"))
        else:
            return render(request, "ptr/setup.html", {
                "message": "Must fill out fields."
            })

    # else GET, render setup page
    else:
        return render(request, "ptr/setup.html")


# display user's profile
@login_required
def profile(request, username):

    try:
        # get user's profile data & render profile page
        user = User.objects.get(username=username)
        user_profile = user.profile

        return render(request, "ptr/profile.html", {
            "user": user,
            "user_profile": user_profile,
            "edit_mode": False
        })
    except User.DoesNotExist:
        return render(request, "ptr/profile.html", {
            "message": "404: Profile Not Found"
        })


@login_required
def edit_profile(request, username):

    try:
        # get user's profile data
        user = User.objects.get(username=username)
        user_profile = user.profile

        # if POST (save-profile btn clicked), update profile data
        if request.method == "POST":
            values = request.POST["values-edit"]
            goals = request.POST["goals-edit"]
            expectations = request.POST["expectations-edit"]
            user_profile.values = values
            user_profile.goals = goals
            user_profile.expectations = expectations
            user_profile.save()
            return HttpResponseRedirect(reverse("profile", args=[username]))

        # else GET (edit-profile btn clicked), render profile page in edit_mode
        return render(request, "ptr/profile.html", {
            "user_profile": user_profile,
            "edit_mode": True
        })

    except Profile.DoesNotExist:
        return render(request, "ptr/profile.html", {
            "message": "Profile not found."
        }, status=404)


@login_required
def home(request):

    return render(request, "ptr/home.html")


@login_required
def track(request):

    user = request.user

    # current date in user's time zone
    current_date = timezone.localdate()

    # retrieve date sent by JS
    check_date = request.GET.get("date")

    # if GET request & date is provided by JS
    if request.method == "GET" and check_date:

        # find first matching Day object where date field equals check_date (or return None)
        day = Day.objects.filter(user=user, date=check_date).first()

        # check whether day exists & contains saved entries
        already_tracked = day is not None and day.day_entries.exists()

        # send result back to JS as JSON response
        return JsonResponse({"already_tracked": already_tracked})

    # if user clicks track-entries btn
    if request.method == "POST":

        # try to retrieve pending_container from JS & convert JSON string into Python dict
        try:
            pending_container = json.loads(request.POST.get("entries-data"))
        # except if string isn't valid or input is missing, raise error message
        except (json.JSONDecodeError, TypeError):
            return render(request, "ptr/track.html", {
                "error": "Invalid pending container data.",
                "date": current_date
            })

        # if pending_container is not a dict, render error message
        if not isinstance(pending_container, dict):
            return render(request, "ptr/track.html", {
                "error": "Invalid pending container type.",
                "date": current_date
            })

        # if pending_container dict is empty, render error message
        if not pending_container:
            return render(request, "ptr/track.html", {
                "error": "Pending container is empty.",
                "date": current_date
            })

        # if 'date' or 'entries' keys are not in pending_container dict, render error message
        if "date" not in pending_container or "entries" not in pending_container:
            return render(request, "ptr/track.html", {
                "error": "Pending container is missing required data.",
                "date": current_date
            })

        # if entries is not a list, render error message
        entries = pending_container["entries"]
        if not isinstance(entries, list):
            return render(request, "ptr/track.html", {
                "error": "Invalid entries type.",
                "date": current_date
            })

        # if entries is empty, render error message
        if not entries:
            return render(request, "ptr/track.html", {
                "error": "There are no entries to track.",
                "date": current_date
            })

        # if entries 'date' value is empty, render error message
        entries_date = pending_container["date"]
        if not entries_date:
            return render(request, "ptr/track.html", {
                "error": "Missing date data.",
                "date": current_date
            })

        # try to parse entries_date string into Python datetime object
        try:
            entries_date = datetime.strptime(entries_date, "%Y-%m-%d")
        except ValueError:
            return render(request, "ptr/track.html", {
                "error": "Date is not in YYYY-MM-DD format.",
                "date": current_date
            })

        # extract date from datetime object
        entries_date = entries_date.date()

        # initialize variables
        total_duration = 0

        # create empty list to temporarily hold valid entries
        valid_entries = []

        # for each entry in today's entries
        for entry in entries:

            # if current entry is not a dict, render error message
            if not isinstance(entry, dict):
                return render(request, "ptr/track.html", {
                    "error": "Invalid entry type.",
                    "date": current_date
                })

            # if any key(s) in entry dict don't exist, render error message
            keys = ['activity', 'rns', 'hours', 'minutes', 'category']
            if not all(key in entry for key in keys):
                return render(request, "ptr/track.html", {
                    "error": "Missing key(s).",
                    "date": current_date
                })

            # get user's form data from entries list via key
            rns = entry["rns"]
            hours = entry["hours"]
            minutes = entry["minutes"]
            category = entry["category"]

            # validate activity & rns values
            if not isinstance(entry["activity"], str):
                return render(request, "ptr/track.html", {
                    "error": "Invalid activity value.",
                    "date": current_date
                })

            if not isinstance(rns, bool):
                return render(request, "ptr/track.html", {
                    "error": "Invalid RNS value.",
                    "date": current_date
                })

            # assign activity according to user selection
            if rns:
                activity = "Rather Not Say"
            else:
                # remove whitespaces from activity string
                activity = entry["activity"].strip()

            # if activity empty string, render error message
            if not activity:
                return render(request, "ptr/track.html", {
                    "error": "Activity has no value.",
                    "date": current_date
                })

            # if hours or minutes are empty strings, render error message
            if not hours or not minutes:
                return render(request, "ptr/track.html", {
                    "error": "Duration has no value.",
                    "date": current_date
                })

            # try to convert hours & minutes strings into integers
            try:
                hours = int(hours)
                minutes = int(minutes)
            except (TypeError, ValueError):
                return render(request, "ptr/track.html", {
                    "error": "Invalid duration.",
                    "date": current_date
                })

            # validate duration values
            if hours < 0 or minutes < 0 or minutes > 59:
                return render(request, "ptr/track.html", {
                    "error": "Invalid duration.",
                    "date": current_date
                })

            # calculate activity's duration & convert into decimal hours
            duration = hours + (minutes / 60)

            if duration > 24:
                return render(request, "ptr/track.html", {
                    "error": "An activity cannot exceed 24 hours.",
                    "date": current_date
                })

            # validate minimum duration
            if duration < 0.25:
                return render(request, "ptr/track.html", {
                    "error": "An activity must be at least 15 minutes.",
                    "date": current_date
                })

            # validate 15-minute increments
            if minutes % 15 != 0:
                return render(request, "ptr/track.html", {
                    "error": "Duration must be in 15-minute increments.",
                    "date": current_date
                })

            # if category not valid, render error message
            if category not in ["P", "T"]:
                return render(request, "ptr/track.html", {
                    "error": "Invalid category.",
                    "date": current_date
                })

            # temporarily append current entry's data to list
            valid_entries.append({
                "activity": activity,
                "duration": duration,
                "category": category
            })

            # sum up each entry's duration to get total_duration for the day
            total_duration += duration

        # if total_duration is <= 24 hrs, get or create Day object, calculate PTR, & track Day
        if total_duration <= 24:

            # ensure all database operations succeed together or are undone if error occurs
            with transaction.atomic():

                # get Day object if already exists or create new one
                day, created = Day.objects.get_or_create(user=user, date=entries_date)

                # if new Day object not created & entries exists, means Day already exists, render error message
                if not created and day.day_entries.exists():
                    return render(request, "ptr/track.html", {
                        "error": "Day is already tracked.",
                        "date": current_date
                    })

                # save each validated entry to the database after all entries pass validation
                for valid_entry in valid_entries:
                    Entry.objects.create(
                        day=day,
                        activity=valid_entry["activity"],
                        duration=valid_entry["duration"],
                        category=valid_entry["category"]
                    )

                # call helper function to calculate PTR percentages
                ptr = calculate_todays_ptr(day)

            # if entries_date is not equal to current_date
            if entries_date != current_date:
                # redirect w/ query parameter to inform JS historical entries successfully tracked
                return HttpResponseRedirect(reverse("track") + "?historical_tracking=true")

            # if entries_date is equal to current_date, render today's after_tracking mode
            return render(request, "ptr/track.html", {
                "date": entries_date,
                "productivity": ptr["productivity"],
                "temptation": ptr["temptation"],
                "after_tracking": True
            })
        # else render error message
        else:
            return render(request, "ptr/track.html", {
                "error": "Total tracked time cannot exceed 24 hours.",
                "date": current_date
            })

    # else GET request
    # if Day object exists for current user on today's date
    try:
        day = Day.objects.get(user=user, date=current_date)

        # call helper function to calculate PTR percentages
        ptr = calculate_todays_ptr(day)

        # assign calculated PTR percentages
        productivity = ptr["productivity"]
        temptation = ptr["temptation"]

        # user already tracked today
        after_tracking = True

    # if today's Day object does not exist
    except Day.DoesNotExist:

        # set productivity & temptation values to 0
        productivity = 0
        temptation = 0

        # user did not track today
        after_tracking = False

    return render(request, "ptr/track.html", {
        "date": current_date,
        "productivity": productivity,
        "temptation": temptation,
        "after_tracking": after_tracking
    })


@login_required
def history(request):

    user = request.user

    # selected_period is "week" by default unless user selects another option
    selected_period = request.GET.get("history", "week")

    supported_periods = ("day", "week", "month", "year")

    # if unsupported period, default to week
    if selected_period not in supported_periods:
        selected_period = "week"

    # get selected_date from the URL query parameter sent by history.html
    selected_date = request.GET.get("date")

    # if user clicks a history navigation link, try to convert date string into a Python date object
    if selected_date:
        try:
            selected_date = date.fromisoformat(selected_date)

        # except for invalid date, default to current date in user's time zone
        except ValueError:
            selected_date = timezone.localdate()

    # else, default to current date in user's time zone on initial visit
    else:
        selected_date = timezone.localdate()

    # create empty lists to store entry, day, week, month data
    daily_ptr = []
    weekly_ptr = []
    monthly_ptr = []
    yearly_ptr = []

    # initialize selected year ptr percentages
    annual_P_percentage = 0
    annual_T_percentage = 0

    # -- PTR WEEK calculation --
    if selected_period == "week":

        # calculate the date 6 days before selected_date to get start_date for the week
        start_date = selected_date - timedelta(days=6)

        current_date = start_date

        # retrieve selected_week's Day objects & related Entry objects to avoid repeated database queries
        week_days = Day.objects.filter(user=user, date__range=(start_date, selected_date)).prefetch_related('day_entries')

        # build date-Day key-value dict to match current_date with its corresponding Day object
        week_days_dict = {day.date: day for day in week_days}

        # while iterating over all days within selected week range, even those not in database
        while current_date <= selected_date:

            # initialize variables
            day_duration = 0
            day_P_duration = 0

            # retrieve Day object from week_days_dict with key that matches current_date
            day = week_days_dict.get(current_date)

            # if Day exists, get all the day's entries
            if day:
                day_entries = day.day_entries.all()
            # else, return empty list
            else:
                day_entries = []

            # for each entry in the day's entries
            for entry in day_entries:

                entry_duration = entry.duration

                # sum up each entry's duration to get day_duration
                day_duration += entry_duration

                # sum up day P duration
                if entry.category == "P":
                    day_P_duration += entry_duration

            # try to calculate & round day_P_percentage, then derive day_T_percentage as remainder so both always total 100
            try:
                day_P_percentage = round((day_P_duration / day_duration) * 100)
                day_T_percentage = 100 - day_P_percentage

            # except if user did not track day, PTR is 0:0
            except ZeroDivisionError:
                day_P_percentage = 0
                day_T_percentage = 0

            # append the day's date & PTR percentages as tuple to weekly_ptr list
            weekly_ptr.append((current_date, day_P_percentage, day_T_percentage))

            # update current_date to next day
            current_date += timedelta(days=1)

    # -- PTR DAY calculation --
    elif selected_period == "day":

        # initialize variables
        day_duration = 0
        entry_percentage = 0

        # try to get Day object for current user where date field is equal to selected_date
        try:
            day = Day.objects.get(user=user, date=selected_date)

            # get all the day's entries
            day_entries = day.day_entries.all()

            # if there are entries to track
            if day_entries:

                # calculate total duration for current day
                day_duration = sum(entry.duration for entry in day_entries)

                # for each entry in day's entries
                for entry in day_entries:

                    # get entry's values
                    entry_activity = entry.activity
                    entry_category = entry.category
                    entry_duration = entry.duration

                    # calculate current entry's percentage of total tracked time, round to one decimal place
                    entry_percentage = round((entry_duration / day_duration) * 100, 1)

                    # append the entry's values as tuple to daily_ptr list
                    daily_ptr.append((entry_activity, entry_category, entry_percentage))

        # except if user did not track day, daily_ptr remains empty
        except Day.DoesNotExist:
            pass


    # -- PTR MONTH calculation --
    elif selected_period == "month":

        # get month & year of selected_date
        selected_month = selected_date.month
        selected_year = selected_date.year

        # calculate number of days in selected_month (weekday value not needed)
        _, month_num_days = calendar.monthrange(selected_year, selected_month)

        # calculate the start & end dates for selected month
        start_date = date(selected_year, selected_month, 1)
        end_date = date(selected_year, selected_month, month_num_days)

        current_date = start_date

        # retrieve selected_month's Day objects & related Entry objects to avoid repeated database queries
        month_days = Day.objects.filter(user=user, date__range=(start_date, end_date)).prefetch_related('day_entries')

        # build date-Day key-value dict to match current_date with its corresponding Day object
        month_days_dict = {day.date: day for day in month_days}

        # while iterating over all days in selected_month
        while current_date <= end_date:

            # initialize week variables
            week_P_duration = 0
            week_T_duration = 0
            week_duration = 0

            # create Boolean flag for when new week begins
            new_week = True

            # initialize week_start at start of new week
            week_start = current_date

            # while iterating over all days in selected week
            while new_week:

                # initialize day variables
                day_P_duration = 0
                day_T_duration = 0
                day_duration = 0

                # get integer of current_date weekday (0 = Monday, 6 = Sunday)
                current_weekday = current_date.weekday()

                # retrieve Day object from month_days_dict with key that matches current_date
                day = month_days_dict.get(current_date)

                # if Day exists, get all the day's entries
                if day:
                    day_entries = day.day_entries.all()
                # else, return empty list
                else:
                    day_entries = []

                # for each entry in the day's entries
                for entry in day_entries:

                    entry_duration = entry.duration

                    # sum up each entry's duration to get day_duration
                    day_duration += entry_duration

                    # sum up day P & T durations
                    if entry.category == "P":
                        day_P_duration += entry_duration
                    elif entry.category == "T":
                        day_T_duration += entry_duration

                # if current_weekday is prior to Sunday & not last day of the month
                if current_weekday < 6 and current_date != end_date:

                    # calculate weekly durations across current_week
                    week_P_duration += day_P_duration
                    week_T_duration += day_T_duration
                    week_duration += day_duration

                    # update current_date to next day
                    current_date += timedelta(days=1)

                    continue

                # else if current_weekday is Sunday or last day of the month
                elif current_weekday == 6 or current_date == end_date:

                    # set last day of week segment equal to current_date
                    week_end = current_date

                    # set current_week equal to specified week segment
                    current_week = (week_start, week_end)

                    # calculate weekly durations
                    week_P_duration += day_P_duration
                    week_T_duration += day_T_duration
                    week_duration += day_duration

                    # try to calculate & round week_P_percentage, then derive week_T_percentage as remainder
                    try:
                        week_P_percentage = round((week_P_duration / week_duration) * 100)
                        week_T_percentage = 100 - week_P_percentage

                    # except if user did not track week, PTR is 0:0
                    except ZeroDivisionError:
                        week_P_percentage = 0
                        week_T_percentage = 0

                    # append the current_week range of dates & PTR percentages as tuple to monthly_ptr list
                    monthly_ptr.append((current_week, week_P_percentage, week_T_percentage))

                    # if reach last day of selected month, advance one day to exit outer loop & start next week
                    if current_date == end_date:
                        current_date += timedelta(days=1)
                        new_week = False
                    # else update current_date to next day & start next week segment
                    else:
                        current_date += timedelta(days=1)
                        new_week = False

    # -- PTR YEAR calculation --
    elif selected_period == "year":

        # initialize year variables for annual_ptr
        year_P_duration = 0
        year_T_duration = 0
        year_duration = 0

        # get year of selected_date
        selected_year = selected_date.year

        # calculate number of days in January
        _, month_num_days = calendar.monthrange(selected_year, 1)

        # calculate the start & end dates for January
        month_start = date(selected_year, 1, 1)
        month_end = date(selected_year, 1, month_num_days)

        # year: Jan 1st - Dec 31
        year_start = date(selected_year, 1, 1)
        year_end = date(selected_year, 12, 31)

        current_date = year_start

        # retrieve selected_year's Day objects & related Entry objects to avoid repeated database queries
        year_days = Day.objects.filter(user=user, date__range=(year_start, year_end)).prefetch_related('day_entries')

        # build date-Day key-value dict to match current_date with its corresponding Day object
        year_days_dict = {day.date: day for day in year_days}

        # while iterating over all days in selected_year
        while current_date <= year_end:

            # initialize month variables
            month_P_duration = 0
            month_T_duration = 0
            month_duration = 0

            # create Boolean flag for when new month begins
            new_month = True

            # initialize month_start at start of new month
            month_start = current_date

            # while iterating over all days in selected month
            while new_month:

                # initialize day variables
                day_P_duration = 0
                day_T_duration = 0
                day_duration = 0

                # retrieve Day object from year_days_dict with key that matches current_date
                day = year_days_dict.get(current_date)

                # if Day exists, get all the day's entries
                if day:
                    day_entries = day.day_entries.all()
                # else, return empty list
                else:
                    day_entries = []

                # for each entry in the day's entries
                for entry in day_entries:

                    entry_duration = entry.duration

                    # sum up each entry's duration to get day_duration
                    day_duration += entry_duration

                    # sum up day P & T durations
                    if entry.category == "P":
                        day_P_duration += entry_duration
                    elif entry.category == "T":
                        day_T_duration += entry_duration

                # if current_date is before last day of selected month
                if current_date < month_end:

                    # calculate monthly durations across selected_month
                    month_P_duration += day_P_duration
                    month_T_duration += day_T_duration
                    month_duration += day_duration

                    # update current_date to next day
                    current_date += timedelta(days=1)

                    continue

                # else if current_date is last day of selected month or year
                elif current_date == month_end or current_date == year_end:

                    selected_month = (month_start, month_end)

                    # calculate monthly durations
                    month_P_duration += day_P_duration
                    month_T_duration += day_T_duration
                    month_duration += day_duration

                    # add monthly durations to total year durations
                    year_P_duration += month_P_duration
                    year_T_duration += month_T_duration
                    year_duration += month_duration

                    # try to calculate & round month_P_percentage, then derive month_T_percentage as remainder
                    try:
                        month_P_percentage = round((month_P_duration / month_duration) * 100)
                        month_T_percentage = 100 - month_P_percentage

                    # except if user did not track month, PTR is 0:0
                    except ZeroDivisionError:
                        month_P_percentage = 0
                        month_T_percentage = 0

                    # try to calculate & round annual_P_percentage, then derive annual_T_percentage as remainder
                    try:
                        annual_P_percentage = round((year_P_duration / year_duration) * 100)
                        annual_T_percentage = 100 - annual_P_percentage

                    # except if user did not track year, PTR is 0:0
                    except ZeroDivisionError:
                        annual_P_percentage = 0
                        annual_T_percentage = 0

                    # append selected_month range of dates & PTR percentages as tuple to yearly_ptr list
                    yearly_ptr.append((selected_month, month_P_percentage, month_T_percentage))

                    # if reach last day of selected year, advance one day to exit outer loop & start next month
                    if current_date == year_end:

                        current_date += timedelta(days=1)
                        new_month = False

                    # else recalculate start & end for next month segment
                    else:

                        # update current_date to next day
                        current_date += timedelta(days=1)

                        # get month of current_date
                        selected_month = current_date.month

                        # calculate number of days in selected_month (weekday value not needed)
                        _, month_num_days = calendar.monthrange(selected_year, selected_month)

                        # calculate the start & end dates for selected_month
                        month_start = date(selected_year, selected_month, 1)
                        month_end = date(selected_year, selected_month, month_num_days)

                        current_date = month_start

                        new_month = False

    # -- OVERALL PTR calculation --

    # initialize variables
    overall_duration = 0
    overall_P_duration = 0

    user = request.user

    # calculate overall duration totals across all user's entries to avoid loading individual entries
    overall_totals = Entry.objects.filter(day__user=user).aggregate(

        # sum up all entry durations & productive entry durations separately
        overall_duration=Sum("duration"),
        overall_P_duration=Sum("duration", filter=Q(category="P"))
    )

    # retrieve aggregated durations & default to 0 if there are no matching entries
    overall_duration = overall_totals["overall_duration"] or 0
    overall_P_duration = overall_totals["overall_P_duration"] or 0

    # calculate & round overall_P_percentage, then derive overall_T_percentage as remainder
    try:
        overall_P_percentage = round((overall_P_duration / overall_duration) * 100)
        overall_T_percentage = 100 - overall_P_percentage

    # except if user did not track duration, overall PTR is 0:0
    except ZeroDivisionError:
        overall_P_percentage = 0
        overall_T_percentage = 0

    # create dict to store context variables
    history_data = {
        "date": selected_date,
        "selected_period": selected_period,
        "daily_ptr": daily_ptr,
        "weekly_ptr": weekly_ptr,
        "monthly_ptr": monthly_ptr,
        "yearly_ptr": yearly_ptr,
        "selected_year_productivity": annual_P_percentage,
        "selected_year_temptation": annual_T_percentage,
        "overall_productivity": overall_P_percentage,
        "overall_temptation": overall_T_percentage
    }

    # if fetch request (ajax=true), send history data to JavaScript as JSON w/o page reload
    if request.GET.get("ajax") == "true":
        return JsonResponse(history_data, status=200)

    # otherwise render history page normally
    return render(request, "ptr/history.html", history_data)


def login_view(request):

    if request.method == "POST":

        # attempt to sign user in
        username = request.POST["username"]
        password = request.POST["password"]
        user = authenticate(request, username=username, password=password)

        # check if authentication successful
        if user is not None:
            login(request, user)

            # redirect to home if user's profile exists, else redirect to setup page
            try:
                user.profile
                return HttpResponseRedirect(reverse("home"))
            except Profile.DoesNotExist:
                return HttpResponseRedirect(reverse("setup"))
        else:
            return render(request, "ptr/login.html", {
                "message": "Invalid username and/or password.",
                "username": username
            })

    # else GET, render login page
    else:
        return render(request, "ptr/login.html")


def logout_view(request):

    logout(request)
    return HttpResponseRedirect(reverse("index"))


def register(request):

    if request.method == "POST":

        username = request.POST["username"]
        email = request.POST["register-email"]
        password = request.POST["password"]
        confirmation = request.POST["confirmation"]

        # ensure password & confirmation match
        if password != confirmation:
            return render(request, "ptr/register.html", {
                "message": "Passwords must match.",
                "username": username,
                "email": email
            })

        # if all fields are filled out, attempt to create new user & redirect to setup
        if username and email and password and confirmation:

            try:
                user = User.objects.create_user(username, email, password)
                user.save()
            except IntegrityError:
                return render(request, "ptr/register.html", {
                    "message": "Username already taken.",
                    "username": username,
                    "email": email
                })
            login(request, user)
            return HttpResponseRedirect(reverse("setup"))

        # else render error message
        return render(request, "ptr/register.html", {
            "message": "Please fill out required fields.",
            "username": username,
            "email": email
        })
    else:
        return render(request, "ptr/register.html")
