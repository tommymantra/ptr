# helper function for track() view
def calculate_todays_ptr(day):

    # retrieve all of today's entries
    entries = day.day_entries.all()

    # initialize variables
    total_duration = 0
    total_P_duration = 0
    total_T_duration = 0

    # for each entry in today's entries
    for entry in entries:

        # sum up each entry's duration to get total_duration for the day
        total_duration += entry.duration

        # if category valid, sum up total P & T durations
        if entry.category == "P":
            total_P_duration += entry.duration
        elif entry.category == "T":
            total_T_duration += entry.duration

    # if total_duration is not 0
    if total_duration:

        # calculate & round total_P_percentage, then derive total_T_percentage as remainder so both always total 100
        total_P_percentage = round((total_P_duration / total_duration) * 100)
        total_T_percentage = 100 - total_P_percentage

    # else day's PTR is 0:0
    else:
        total_P_percentage = 0
        total_T_percentage = 0

    return {
        "productivity": total_P_percentage,
        "temptation": total_T_percentage
    }
