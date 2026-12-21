// select track-container element from track.html
const track_container = document.querySelector('.track-container');

// initialize variable to store the user-specific localStorage key
let pending_entries_key = null;

// if track-container exists, retrieve the logged-in user's ID from its data attribute
if (track_container) {
    const user_id = track_container.dataset.userId;

    // create a unique localStorage key using the user's ID to keep pending entries separate b/w different accounts
    pending_entries_key = `ptr-pending-entries-${user_id}`;
}

// retrieve CSRF token from hidden form field for POST requests
const csrftoken = document.querySelector('[name=csrfmiddlewaretoken]').value;

// detect user's local time zone from browser settings
const user_timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;

// send user's time zone to Django
fetch(set_timezone_url, {
    method: "POST",

    // include CSRF token in request header for security
    headers: {
        "X-CSRFToken": csrftoken
    },

    // format & submit user's time zone as POST data
    body: new URLSearchParams({
        timezone: user_timezone
    })
});

document.addEventListener('DOMContentLoaded', function() {

    if (typeof Chart !== 'undefined') {

        // disable default chart.js legend
        Chart.defaults.plugins.legend.display = false;

        // set chart default text color to orange
        Chart.defaults.color = '#F67F52';

        // scale Chart.js defaults to match the original 175% browser zoom
        Chart.defaults.font.size = 18;
        Chart.defaults.elements.point.radius = 5.25;
        Chart.defaults.elements.point.hoverRadius = 7;
        Chart.defaults.elements.arc.borderWidth = 3.5;
        Chart.defaults.scale.ticks.padding = 5.25;
        Chart.defaults.plugins.tooltip.padding = 10.5;
    }

    const date_element = document.querySelector('[name="date"]');
    if (date_element) {

        // format Django date for display (MM/DD/YYYY) on initial page load
        date_element.textContent = new Date(date_element.textContent + 'T00:00:00').toLocaleDateString();
    }

    const add_entry_btn = document.querySelector('.add-entry-btn');
    if (add_entry_btn) {
        add_entry_btn.addEventListener('click', add_entry);
    }

    const track_entries_form = document.querySelector('.track-entries-form');
    if (track_entries_form) {
        track_entries_form.addEventListener('submit', run_track_entries);
    }

    // retrieve URL query parameters
    const params = new URLSearchParams(window.location.search);

    // if historical entries successfully tracked
    if (params.get('historical_tracking') === 'true') {

        // clear pending entries
        clear_entries();

        // remove query parameter from URL
        history.replaceState(null, "", window.location.pathname);
    }

    // if element exists, run assigned function
    if (document.querySelector('.entry-list')) {
        restore_entries();
        check_pending_entries();
    }

    if (document.querySelector('.daily-ptr')) {
        clear_entries();
    }

    if (document.querySelector('.prev-next-btns')) {
        // select previous & next buttons
        const prev_btn = document.querySelector('#prev-btn');
        const next_btn = document.querySelector('#next-btn');

        // when previous or next button clicked, run function
        prev_btn.addEventListener('click', navigate_period);
        next_btn.addEventListener('click', navigate_period);
    }

    if (document.querySelector('.selected-period')) {

        // select JSON data from history.html & convert into JS arrays
        const daily_ptr = JSON.parse(
            document.getElementById('daily-ptr-data').textContent
        );

        const weekly_ptr = JSON.parse(
            document.getElementById('weekly-ptr-data').textContent
        );

        const monthly_ptr = JSON.parse(
            document.getElementById('monthly-ptr-data').textContent
        );

        const yearly_ptr = JSON.parse(
            document.getElementById('yearly-ptr-data').textContent
        );

        // combine history datasets into one JS object
        const data = {
            daily_ptr: daily_ptr,
            weekly_ptr: weekly_ptr,
            monthly_ptr: monthly_ptr,
            yearly_ptr: yearly_ptr
        }

        change_period();

        // assign week_btn to 'selected' class (darker orange) by default on initial page load
        const week_btn = document.querySelector('#week-btn');
        week_btn.classList.add('selected');

        // pass JS object containing history datasets to function
        create_chart(data);
    }

    // --- dynamic error clearing ---

    // if elements exist, whenever input changes, clear error message
    const activity_options = document.querySelector('.activity-options');
    const activity_input = document.querySelector('.add-activity');

    if (activity_options && activity_input) {
        activity_options.addEventListener('input', () => {
            activity_input.setCustomValidity("");
        });
    }

    const duration_input = document.querySelector('.add-duration');
    const hours_input = document.querySelector('#hours');
    const minutes_input = document.querySelector('#minutes');

    if (duration_input && hours_input && minutes_input) {
        duration_input.addEventListener('input', () => {
            hours_input.setCustomValidity("");
            minutes_input.setCustomValidity("");
        });
    }

    const category_button = document.querySelector('[name="add-category"]');

    if (category_button) {
        category_button.addEventListener('input', () => {
            category_button.setCustomValidity("");
        });
    }
});

function add_entry(event) {

    // prevent normal form submission (i.e. page refresh)
    event.preventDefault();

    // retrieve pending entries from the logged-in user's localStorage key
    const retrieve_entries = localStorage.getItem(pending_entries_key);

    // get current date in user's time zone
    const current_date = document.querySelector('.track-container').dataset.currentDate;

    // declare variables
    let entries;
    let pending_container

    // if localStorage key does not exist, return empty array
    if (retrieve_entries === null) {
        entries = [];
    // else convert JSON string into JS array & retrieve pending entries array
    } else {
        pending_container = JSON.parse(retrieve_entries);
        entries = pending_container.entries;
    }

    // if there are no pending entries yet
    if (entries.length === 0) {
        // if container does not exist, create empty JS object to store date & entries properties
        if (!pending_container) {
            pending_container = {};
            // store entries property
            pending_container.entries = entries;
        }

        // update object's date property to current_date
        pending_container.date = current_date;
    }

    // get element with class add-entry-form
    const entry_form = document.querySelector('.add-entry-form');

    // if form validation fails, do not add entry
    const report_valid = entry_form.reportValidity();
    if (!report_valid) {
        return;
    }

    // create FormData object to collect form data
    const entry_data = new FormData(entry_form);

    // get individual values from add-entry-form
    const activity = entry_data.get('add-activity');
    // check if checkbox is included in FormData (true if checked, false if unchecked)
    const rns = entry_data.has('rather-not-say');
    const hours = entry_data.get('add-hours');
    const minutes = entry_data.get('add-minutes');
    const category = entry_data.get('add-category');

    // select elements to display error messages
    const activity_input = document.querySelector('.add-activity');
    activity_input.maxLength = 40;
    const rns_box = document.querySelector('[name="rather-not-say"]');
    const hours_input = document.querySelector('#hours');
    const minutes_input = document.querySelector('#minutes');
    const category_button = document.querySelector('[name="add-category"]');
    const p_category = document.querySelector('#p-category');
    const t_category = document.querySelector('#t-category');

    // clear old errors before validation checks
    activity_input.setCustomValidity("");
    minutes_input.setCustomValidity("");
    category_button.setCustomValidity("");

    // if activity is empty or contains only whitespace & rns is unchecked, display error message
    if (activity.trim() === "" && !rns) {
        activity_input.setCustomValidity("Please enter an activity or select 'Rather Not Say.'");
        activity_input.reportValidity();
        return;
    }

    // if activity & rns both filled out, display error message
    if (activity.trim() !== "" && rns) {
        activity_input.setCustomValidity("'Activity' and 'Rather Not Say' fields cannot both be filled out.");
        activity_input.reportValidity();
        return;
    }

    // if activity time exceeds 24 hours, display error message
    if (hours === "24" && minutes > "0") {
        minutes_input.setCustomValidity("An activity cannot exceed 24 hours.");
        minutes_input.reportValidity();
        return;
    }

    if (hours === "0" && minutes === "0") {
        hours_input.setCustomValidity("Hours and minutes cannot both be 0.")
        hours_input.reportValidity();
        return;
    }

    // if no category selected, display error message
    if (!category) {
        category_button.setCustomValidity("Please select a category.");
        category_button.reportValidity();
        return;
    }

    // create unique id to add to entry object
    const id = self.crypto.randomUUID();

    // save entry's values as JS object
    const entry = {
        activity: activity,
        rns: rns,
        hours: hours,
        minutes: minutes,
        category: category,
        id: id
    };

    // add entry object to entries array before saving
    entries.push(entry);

    // convert array of JS objects into JSON string & save it under the logged-in user's localStorage key
    localStorage.setItem(pending_entries_key, JSON.stringify(pending_container));

    // hide no-entries error & display message once a pending entry exists
    const no_entries = document.querySelector('.no-entries');
    no_entries.hidden = true;

    const add_first_entry = document.querySelector('.add-first-entry');
    add_first_entry.hidden = true;

    // get element with class entry-list
    const entry_list = document.querySelector('.entry-list');

    // remove entry_list hidden state to make visible
    entry_list.hidden = false;

    // clear existing entries from entry_list
    entry_list.querySelector('ol').textContent = "";

    // clear original input fields
    activity_input.value = "";
    rns_box.checked = false;
    hours_input.value = 0;
    minutes_input.value = 0;
    p_category.checked = false;
    t_category.checked = "";

    // rebuild entries with buttons, text, & event listeners
    restore_entries();
}

function restore_entries() {

    // retrieve pending entries from the logged-in user's localStorage key
    const retrieve_entries = localStorage.getItem(pending_entries_key);

    // retrieve add-first-entry message
    const add_first_entry = document.querySelector('.add-first-entry');

    // get current date in user's time zone
    const current_date = document.querySelector('.track-container').dataset.currentDate;

    // if localStorage key does not exist, display message & end function
    if (retrieve_entries === null) {
        add_first_entry.hidden = false;
        return;
    }

    let entries;

    // convert JSON string into JS array & retrieve pending entries array
    const pending_container = JSON.parse(retrieve_entries);
    entries = pending_container.entries;

    // if there are no pending entries yet
    if (entries.length === 0) {

        // update object's date property to current_date
        pending_container.date = current_date;

        // save updated pending_container under the logged-in user's localStorage key
        localStorage.setItem(pending_entries_key, JSON.stringify(pending_container));

        // display message & end function
        add_first_entry.hidden = false;
        return;
    }

    // get element with class entry-list
    const entry_list = document.querySelector('.entry-list');

    // remove entry_list hidden state to make visible
    entry_list.hidden = false;

    // for each entry in entries array
    entries.forEach(entry => {

        // recreate paragraph entry element to be placed in entry_list
        const entry_item = document.createElement('p');

        // create div entry element to store text
        const text_container = document.createElement('div');
        text_container.className = 'entry-item-text';

        // create div entry element to store buttons (separate from text_container so won't be deleted)
        const button_container = document.createElement('div');
        button_container.className = 'entry-btns';

        // attach JS object's id (entry.id) to HTML element (entry_item)
        entry_item.dataset.id = entry.id;

        const activity_input = entry.activity;

        // indicate format of entry values
        if (activity_input.trim() !== "") {
            text_container.textContent = `${activity_input} | ${entry.hours} hr ${entry.minutes} min | ${entry.category}`;
        } else {
            text_container.textContent = `Rather Not Say | ${entry.hours} hr ${entry.minutes} min | ${entry.category}`;
        }

        // check what category user selects & apply appropriate color to list item
        if (entry.category === 'P') {
            text_container.classList.add('productivity');
        } else if (entry.category === 'T') {
            text_container.classList.add('temptation');
        }

        // create edit_button element
        const edit_button = document.createElement('button');
        edit_button.textContent = 'Edit';
        edit_button.className = 'entry-btn'

        // --- DELETE ---
        // create delete_button element
        const delete_button = document.createElement('button');
        delete_button.textContent = 'Delete';
        delete_button.className = 'entry-btn'

        // when delete_button clicked
        delete_button.addEventListener('click', () => {

            // display confirmation message
            const delete_message = confirm("Do you want to delete this entry?");

            // if user clicks 'OK', remove entry from page & localStorage
            if (delete_message) {

                entry_item.remove();

                // keep entries whose ids don't match the current entry's id & save in localStorage
                entries = entries.filter(entry => entry.id !== entry_item.dataset.id);

                // reassign filtered array to object's entries property
                pending_container.entries = entries;

                // save updated pending_container under the logged-in user's localStorage key
                localStorage.setItem(pending_entries_key, JSON.stringify(pending_container));

                // if no entries remain, hide entry-list & display message
                if (entries.length === 0) {
                    entry_list.hidden = true;
                    add_first_entry.hidden = false;
                }
            }
        });

        // when edit_button clicked
        edit_button.addEventListener('click', () => {

            // --- EDIT ---
            // if textContent equals 'Edit', change to 'Save' & enter edit mode
            if (edit_button.textContent === 'Edit') {
                edit_button.textContent = 'Save';

                // create cancel_button & append to button_container element
                const cancel_button = document.createElement('button');
                cancel_button.textContent = 'Cancel';
                cancel_button.className = 'entry-btn cancel';
                button_container.append(cancel_button);

                // hide delete_button
                delete_button.style.display = "none";

                // create new input elements & set their values to entry's original values
                const activity = document.createElement('input');
                activity.type = 'text';
                activity.className = 'activity-input';
                activity.value = entry.activity;
                activity.maxLength = 40;

                const rns_container = document.createElement('div');
                const rns = document.createElement('input');
                rns.type = 'checkbox';
                rns.className = 'rns-input';
                rns.checked = entry.rns;
                const rns_label = document.createElement('label');
                rns_label.textContent = 'RNS';
                rns_container.append(rns, rns_label);

                const hours = document.createElement('input');
                hours.type = 'number';
                hours.className = 'hours-input';
                hours.value = entry.hours;
                hours.min = '0';
                hours.max = '24';
                hours.step = '1';

                const minutes = document.createElement('input');
                minutes.type = 'number';
                minutes.className = 'minutes-input';
                minutes.value = entry.minutes;
                minutes.min = '0';
                minutes.max = '45';
                minutes.step = '15';


                // create category options, set their values & text, & append to category element
                const category_container = document.createElement('div');
                const category = document.createElement('select');
                const category_label = document.createElement('label');
                category_label.textContent = 'Category'
                const p_option = document.createElement('option');
                p_option.value = 'P';
                p_option.textContent = 'P';
                const t_option = document.createElement('option');
                t_option.value = 'T';
                t_option.textContent = 'T';
                category.append(p_option, t_option);
                category.className = 'category-input';
                category.value = entry.category;
                category_container.append(category, category_label);

                // clear text_container's existing text & append new elements to it
                text_container.textContent = "";
                text_container.append(activity, rns_container, hours, minutes, category_container);

                // --- dynamic error clearing ---
                // if elements exist, whenever input changes, clear error message
                if (activity && rns) {
                    activity.addEventListener('input', () => {
                        activity.setCustomValidity("");
                    });

                    rns.addEventListener('change', () => {
                        activity.setCustomValidity("");
                    });
                }

                if (hours && minutes) {
                    hours.addEventListener('input', () => {
                        hours.setCustomValidity("");
                    });

                    minutes.addEventListener('input', () => {
                        minutes.setCustomValidity("");
                    });
                }

                // --- CANCEL ---
                // when cancel_button clicked
                cancel_button.addEventListener('click', () => {

                    // restore entry's original text
                    text_container.textContent = `${entry.activity} | ${entry.hours} hr ${entry.minutes} min | ${entry.category}`

                    // remove cancel_button
                    cancel_button.remove()

                    // update edit_button to 'Edit' & show delete_button
                    edit_button.textContent = 'Edit';
                    delete_button.style.display = "";

                })

            // --- SAVE ---
            // else set each entry element equal to it's current input value
            } else {
                const activity = text_container.querySelector('.activity-input');
                const rns = text_container.querySelector('.rns-input');
                const hours = text_container.querySelector('.hours-input');
                const minutes = text_container.querySelector('.minutes-input');
                const category = text_container.querySelector('.category-input');

                // clear old errors before validation checks
                activity.setCustomValidity("");
                hours.setCustomValidity("");
                minutes.setCustomValidity("");
                category.setCustomValidity("");

                // if activity is empty or contains only whitespace & rns is unchecked, display error message
                if (activity.value.trim() === "" && !rns.checked) {
                    activity.setCustomValidity("Please enter an activity or select 'Rather Not Say.'");
                    activity.reportValidity();
                    return;
                }

                // if activity & rns both filled out, display error message
                if (activity.value.trim() !== "" && rns.checked) {
                    activity.setCustomValidity("'Activity' and 'Rather Not Say' fields cannot both be filled out.");
                    activity.reportValidity();
                    return;
                }

                // if hours or minutes is empty or contains only whitespaces, display error message
                if (hours.value.trim() === "") {
                    hours.setCustomValidity("Please fill out this field.");
                    hours.reportValidity();
                    return;
                }

                if (minutes.value.trim() === "") {
                    minutes.setCustomValidity("Please fill out this field.");
                    minutes.reportValidity();
                    return;
                }

                // convert hours & minutes values to numbers
                const hours_value = Number(hours.value);
                const minutes_value = Number(minutes.value);

                // calculate activity's duration & convert into decimal hours
                const duration = hours_value + (minutes_value / 60);

                // validate duration values
                if (hours_value < 0) {
                    hours.setCustomValidity("Value must be greater than or equal to 0.");
                    hours.reportValidity();
                }

                if (minutes_value < 0) {
                    minutes.setCustomValidity("Value must be greater than or equal to 0.");
                    minutes.reportValidity();
                    return;
                }

                if (minutes_value > 45) {
                    minutes.setCustomValidity("Value must be less than or equal to 45.");
                    minutes.reportValidity();
                    return;
                }

                if (hours_value > 24) {
                    hours.setCustomValidity("Value must be less than or equal to 24.");
                    hours.reportValidity();
                    return;
                }

                if (duration > 24) {
                    minutes.setCustomValidity("An activity cannot exceed 24 hours.");
                    minutes.reportValidity();
                    return;
                }

                if (hours_value === 0 && minutes_value === 0) {
                    hours.setCustomValidity("Hours and minutes cannot both be 0.");
                    hours.reportValidity();
                    return;
                }

                if (minutes_value % 15 != 0) {
                    minutes.setCustomValidity("Duration must be in 15-minute increments.");
                    minutes.reportValidity();
                    return;
                }

                // else update entry's values to current input values
                entry.activity = activity.value;
                entry.rns = rns.checked;

                entry.hours = hours.value;
                entry.minutes = minutes.value;

                entry.category = category.value;

                // remove old category classes
                text_container.classList.remove('productivity', 'temptation');

                // check what category user selects & apply appropriate color to list item
                if (entry.category === 'P') {
                    text_container.classList.add('productivity');
                } else if (entry.category === 'T') {
                    text_container.classList.add('temptation');
                }

                // indicate format of entry values
                if (entry.activity.trim() !== "") {
                    text_container.textContent = `${entry.activity} | ${entry.hours} hr ${entry.minutes} min | ${entry.category}`;
                } else {
                    text_container.textContent = `Rather Not Say | ${entry.hours} hr ${entry.minutes} min | ${entry.category}`;
                }

                // convert array of JS objects into JSON string & save it under the logged-in user's localStorage key
                localStorage.setItem(pending_entries_key, JSON.stringify(pending_container));

                // change button to 'Edit'
                edit_button.textContent = 'Edit';

                // show delete_button
                delete_button.style.display = "";

                // select element w/ 'cancel' class (cancel_button) & remove it
                const cancel_button = entry_item.querySelector('.cancel');
                cancel_button.remove();
            }
        });

        // append buttons to button_container element
        button_container.append(edit_button, delete_button);

        // append text & button containers to entry_item
        entry_item.append(text_container, button_container);

        // append entry_item to 'ol' element in entry-list container
        entry_list.querySelector('ol').append(entry_item);
    });
}

// boolean flag to determine whether a Day has already been tracked
let already_tracked = false;

// store already_tracked_error element for access across functions
const already_tracked_error = document.querySelector('.already-tracked');

// check if there are pending entries from a previous date
function check_pending_entries() {

    // retrieve pending entries from the logged-in user's localStorage key
    const retrieve_entries = localStorage.getItem(pending_entries_key);

    // if localStorage key does not exist, end function
    if (retrieve_entries === null) {
        return;
    }

    // convert JSON string into JS array
    const pending_container = JSON.parse(retrieve_entries);

    // retrieve pending entries array
    const entries = pending_container.entries;

    // if there are no pending entries, end function
    if (entries.length === 0) {
        return;
    }

    // select HTML element w/ class 'untracked-date'
    const entries_date = document.querySelector('.untracked-date');

    // populate the HTML date placeholder with the pending entries' date
    entries_date.textContent = pending_container.date;

    // retrieve current date
    const current_date = document.querySelector('.track-container').dataset.currentDate;

    // if entries' date equals current date, end function
    if (entries_date.textContent === current_date) {
        return;
    }

    // send GET request to Django with pending date as query parameter & convert JSON into JS object
    fetch(`${track_url}?date=${pending_container.date}`)
        .then(response => response.json())
        .then(data => {

            // if Day already tracked, exit callback
            already_tracked = data.already_tracked;

            if (already_tracked) {
                return;
            }

            // otherwise, display untracked dialog
            const untracked_dialog = document.querySelector('.untracked-dialog');
            untracked_dialog.showModal();

            // select form in dialog
            const untracked_form = document.querySelector('.untracked-form');

            // when untracked_form submitted
            untracked_form.addEventListener('submit', (event) => {

                // prevent normal form submission (i.e. page refresh)
                event.preventDefault();

                // determine which untracked-option user selected
                const selected_option = document.querySelector('[name="untracked-option"]:checked').value;

                // if 'finish', close dialog to allow user to finish tracking
                if (selected_option === 'finish') {
                    untracked_dialog.close();

                // else if 'track', close dialog & track historical entries w/o normal form submission
                } else if (selected_option === 'track') {
                    untracked_dialog.close();
                    track_entries();

                // else if 'discard', close dialog, run clear_entries function, reload page
                } else if (selected_option === 'discard') {
                    untracked_dialog.close();
                    clear_entries();
                    // reload will initialize fresh tracking session for current date
                    location.reload();
                }
            });
        });
}

// handle track logic for both current day & previously untracked entries
function track_entries() {

    // retrieve pending entries from the logged-in user's localStorage key
    const retrieve_entries = localStorage.getItem(pending_entries_key);

    // select track error messages
    const no_entries = document.querySelector('.no-entries');
    const over_24 = document.querySelector('.over-24')

    // hide previous error messages
    no_entries.hidden = true;
    over_24.hidden = true;
    already_tracked_error.hidden = true;

    // if localStorage key does not exist, display HTML error & end function
    if (retrieve_entries === null) {
        no_entries.hidden = false;
        return;
    }

    // convert JSON string into JS array & retrieve pending entries array
    const pending_container = JSON.parse(retrieve_entries);
    const entries = pending_container.entries;

    // if there are no entries to track, display HTML error & end function
    if (entries.length === 0) {
        no_entries.hidden = false;
        return;
    }

    // calculate total_duration of pending entries
    let total_hours = 0;
    let total_minutes = 0;

    entries.forEach(entry => {
        total_hours += Number(entry.hours);
        total_minutes += Number(entry.minutes);
    })

    const total_duration = total_hours + (total_minutes / 60);

    // if total_duration exceeds 24, display HTML error & end function
    if (total_duration > 24) {
        over_24.hidden = false;
        return;
    }

    // if date is already tracked, display error & end function
    if (already_tracked) {
        already_tracked_error.hidden = false;
        return;
    }

    // stringify array to pass pending_container to Django via hidden input field
    const entries_data = document.querySelector('[name="entries-data"]');
    entries_data.value = JSON.stringify(pending_container);

    const track_entries_form = document.querySelector('.track-entries-form');

    const track_confirmation = confirm(
        "Once tracked, today’s entries cannot be edited or undone. Are you sure you want to continue?"
    )

    // if user clicks 'OK', submit track entries form
    if (track_confirmation) {
        track_entries_form.submit();
    }
}

// handle normal track form submission for current day
function run_track_entries(event) {

    event.preventDefault();

    track_entries();
}

function clear_entries() {

    // remove pending entries from the logged-in user's localStorage key
    localStorage.removeItem(pending_entries_key);
}

// set selected_period equal to week by default
let selected_period = 'week';

// initialize variable to store & replace charts when navigating between periods
let ptr_chart = null;

// retrieve updated history data from Django when user changes period
function update_history() {

    // retrieve selected date
    let date = document.querySelector('.history-container').dataset.selectedDate;

    // convert date string into JS Date object
    date = new Date(date + 'T00:00:00');

    // convert Date object to YYYY-MM-DD string (first 10 chars) to send to Django
    const formatted_date = date.toISOString().slice(0, 10);

    const history_params = new URLSearchParams({
        date: formatted_date,
        history: selected_period
    });

    // retrieve history url w/ params, fetch updated history data from Django, convert response to JSON
    fetch(`${history_url}?${history_params}&ajax=true`)
        .then(response => response.json())
        .then(data => {

            // update chart w/ newly fetched data
            create_chart(data);
        });
}

// dynamically changes selected period
function change_period() {

    // selected period buttons
    const day_btn = document.querySelector('#day-btn');
    const week_btn = document.querySelector('#week-btn');
    const month_btn = document.querySelector('#month-btn');
    const year_btn = document.querySelector('#year-btn');

    // when clicked, update selected_period, history data, & assign btn to 'selected' class (darker orange)
    day_btn.addEventListener('click', () => {
        selected_period = 'day';
        day_btn.classList.add('selected');
        week_btn.classList.remove('selected');
        month_btn.classList.remove('selected');
        year_btn.classList.remove('selected');
        update_history();
    })

    week_btn.addEventListener('click', () => {
        selected_period = 'week';
        day_btn.classList.remove('selected');
        week_btn.classList.add('selected');
        month_btn.classList.remove('selected');
        year_btn.classList.remove('selected');
        update_history();
    })

    month_btn.addEventListener('click', () => {
        selected_period = 'month';
        day_btn.classList.remove('selected');
        week_btn.classList.remove('selected');
        month_btn.classList.add('selected');
        year_btn.classList.remove('selected');
        update_history();
    })

    year_btn.addEventListener('click', () => {
        selected_period = 'year';
        day_btn.classList.remove('selected');
        week_btn.classList.remove('selected');
        month_btn.classList.remove('selected');
        year_btn.classList.add('selected');
        update_history();
    })

}

// dynamically navigates within selected period
function navigate_period(event) {

    event.preventDefault();

    // retrieve selected date
    let date = document.querySelector('.history-container').dataset.selectedDate;

    // convert selected date string into JS Date object
    date = new Date(date + 'T00:00:00Z');

    // if prev_btn triggered event
    if (event.currentTarget.id === 'prev-btn') {

        // if day, subtract one day from selected date
        if (selected_period === 'day') {
            date.setUTCDate(date.getUTCDate() - 1);
        }

        // if week, subtract 7 days from selected date
        else if (selected_period === 'week') {
            date.setUTCDate(date.getUTCDate() - 7);
        }

        // if month, subtract one month from selected date
        else if (selected_period === 'month') {
            date.setUTCMonth(date.getUTCMonth() - 1);
        }

        // if year, subtract one year from selected date
        else if (selected_period === 'year') {
            date.setUTCFullYear(date.getUTCFullYear() - 1)
        }

    // else if next_btn triggered event
    } else if (event.currentTarget.id === 'next-btn') {

        // if day, add one day from selected date
        if (selected_period === 'day') {
            date.setUTCDate(date.getUTCDate() + 1);
        }

        // if week, add 7 days from selected date
        else if (selected_period === 'week') {
            date.setUTCDate(date.getUTCDate() + 7);
        }

        // if month, add one month from selected date
        else if (selected_period === 'month') {
            date.setUTCMonth(date.getUTCMonth() + 1);
        }

        // if year, add one year from selected date
        else if (selected_period === 'year') {
            date.setUTCFullYear(date.getUTCFullYear() + 1)
        }
    }

    // format date as YYYY-MM-DD string (first 10 chars) to send to Django
    const formatted_date = date.toISOString().slice(0, 10);

    const history_params = new URLSearchParams({
        date: formatted_date,
        history: selected_period
    });

    // retrieve history url w/ params, fetch updated history data from Django, convert response to JSON
    fetch(`${history_url}?${history_params}&ajax=true`)
        .then(response => response.json())
        .then(data => {

            // format Django date for display (MM/DD/YYYY) & update date element
            const new_date = document.querySelector('[name="date"]');
            const display_date = new Date(data.date + 'T00:00:00').toLocaleDateString();
            new_date.textContent = display_date;

            // update stored date with the date returned by Django
            document.querySelector('.history-container').dataset.selectedDate = data.date;

            // update chart w/ newly fetched data
            create_chart(data);
        });
}

function create_chart(data) {

    // select history chart & chart container
    const history_chart = document.getElementById('history-chart');
    const chart_container = document.querySelector('.chart-container');

    // select elements to display above chart
    const chart_legend = document.getElementById('chart-legend');
    const selected_year_ptr = document.getElementById('selected-year-ptr');
    const overall_ptr = document.getElementById('overall-ptr');

    // display chart container, legend, & overall ptr if hidden before
    chart_container.style.display = 'block';
    chart_legend.hidden = false;
    overall_ptr.hidden = false;

    // select no_data message element
    const no_data = document.querySelector('.no-data');

    // hide no_data message before drawing chart
    no_data.hidden = true;

    // check whether a value contains tracking data
    const has_data = value => value > 0;

    // destroy existing chart before creating a new one
    if (ptr_chart) {
        ptr_chart.destroy();
    }

    // extract activity, category, & percentage from each entry in daily_ptr list
    const daily_activities = data.daily_ptr.map(entry => entry[0]);
    // assign blue for 'P' & red for 'T'
    const daily_categories = data.daily_ptr.map(entry=>
        entry[1] === 'P' ? '#C1DDF2' : '#E88B91'
    );
    const daily_percentages = data.daily_ptr.map(entry => entry[2]);

    // extract current_date (displays on X-axis), day P & T percentages from each day in weekly_ptr list
    const weekly_dates = data.weekly_ptr.map(day =>

        // convert date to user's local date format
        new Date(day[0] + 'T00:00:00').toLocaleDateString(undefined, {
            month: 'short',
            day: 'numeric'
        })

    );
    const weekly_productivity = data.weekly_ptr.map(day => day[1]);
    const weekly_temptation = data.weekly_ptr.map(day => day[2]);

    // extract current_week, week P & T perecentages from each week in monthly_ptr list
    const monthly_weeks = data.monthly_ptr.map(week => {

        // convert week date range to user's local date format
        const start_date = new Date(week[0][0] + 'T00:00:00').toLocaleDateString(undefined, {
            month: 'short',
            day: 'numeric'
        });

        const end_date = new Date(week[0][1] + 'T00:00:00').toLocaleDateString(undefined, {
            day: 'numeric'
        });

        // display a single date if start & end dates are identical
        if (start_date === end_date) {
            return start_date;
        } else {
            return `${start_date} - ${end_date}`;
        }
    });
    const monthly_productivity = data.monthly_ptr.map(week => week[1]);
    const monthly_temptation = data.monthly_ptr.map(week => week[2]);

    // extract current_month, month P & T perecentages from each month in yearly_ptr list
    const yearly_months = data.yearly_ptr.map(month =>

        // convert month to user's local date format
        new Date(month[0][0] + 'T00:00:00').toLocaleDateString(undefined, {
            month: 'short'
        })

    );
    const yearly_productivity = data.yearly_ptr.map(month => month[1]);
    const yearly_temptation = data.yearly_ptr.map(month => month[2]);

    // if selected_period contains data, draw chart in container & store in ptr_chart
    if (selected_period === 'day') {

        if (data.daily_ptr.length > 0) {
            selected_year_ptr.hidden = true;
            ptr_chart = new Chart(history_chart, {
                type: 'pie',
                data: {
                    labels: daily_activities,
                    datasets: [{
                        data: daily_percentages,
                        backgroundColor: daily_categories
                    }]
                },
                options: {
                    // allow chart to resize with container
                    responsive: true,
                    maintainAspectRatio: false
                }
            });

        // else display no_data message & hide chart container, legend, year & overall ptr
        } else {
            no_data.hidden = false;
            chart_container.style.display = 'none';
            chart_legend.hidden = true;
            selected_year_ptr.hidden = true;
            overall_ptr.hidden = true;
        }
    }

    else if (selected_period === 'week') {

        if (weekly_productivity.some(has_data) || weekly_temptation.some(has_data)) {
            selected_year_ptr.hidden = true;
            ptr_chart = new Chart(history_chart, {
                type: 'bar',
                data: {
                    labels: weekly_dates,
                    datasets: [
                        {
                            data: weekly_productivity,
                            backgroundColor: '#C1DDF2'
                        },
                        {
                            data: weekly_temptation,
                            backgroundColor: '#E88B91'
                        }
                    ]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    // Y-axis values
                    scales: {
                        y: {
                            min: 0,
                            max: 100
                        }
                    }
                }
            });
        } else {
            no_data.hidden = false;
            chart_container.style.display = 'none';
            chart_legend.hidden = true;
            selected_year_ptr.hidden = true;
            overall_ptr.hidden = true;
        }
    }

    else if (selected_period === 'month') {

        if (monthly_productivity.some(has_data) || weekly_temptation.some(has_data)) {
            selected_year_ptr.hidden = true;
            ptr_chart = new Chart(history_chart, {
                type: 'line',
                data: {
                    labels: monthly_weeks,
                    datasets: [
                        {
                            data: monthly_productivity,
                            borderColor: '#C1DDF2'
                        },
                        {
                            data: monthly_temptation,
                            borderColor: '#E88B91'
                        }
                    ]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    scales: {
                        y: {
                            min: 0,
                            max: 100,
                        }
                    }
                }
            });
        } else {
            no_data.hidden = false;
            chart_container.style.display = 'none';
            chart_legend.hidden = true;
            selected_year_ptr.hidden = true;
            overall_ptr.hidden = true;
        }
    }

    else if (selected_period === 'year') {

        if (yearly_productivity.some(has_data) || yearly_temptation.some(has_data)) {

            // display selected_year_ptr
            selected_year_ptr.hidden = false;

            // update selected_year_ptr percentages & extract year from selected date (first 4 chars)
            selected_year_ptr.querySelector('[name="productivity"]').textContent = data.selected_year_productivity;
            selected_year_ptr.querySelector('[name="temptation"]').textContent = data.selected_year_temptation;
            selected_year_ptr.querySelector('[name="date"]').textContent = `${data.date.slice(0, 4)} PTR`;

            ptr_chart = new Chart(history_chart, {
                type: 'line',
                data: {
                    labels: yearly_months,
                    datasets: [
                        {
                            data: yearly_productivity,
                            borderColor: '#C1DDF2'
                        },
                        {
                            data: yearly_temptation,
                            borderColor: '#E88B91'
                        }
                    ]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    scales: {
                        y: {
                            min: 0,
                            max: 100
                        }
                    }
                }
            });
        } else {
            no_data.hidden = false;
            chart_container.style.display = 'none';
            chart_legend.hidden = true;
            selected_year_ptr.hidden = true;
            overall_ptr.hidden = true;
        }
    }
}
