# PTR
**Productivity-Temptation Ratio | Version 1.0**

PTR is a productivity-tracking application designed to help users better understand how they spend their time by recording daily activities and categorizing them as either Productive (P) or Temptation (T).

Through interactive visualizations and historical tracking, PTR provides a way to recognize behavioral patterns, identify productive habits and recurring distractions, and make more intentional decisions about how time is spent.

[Watch the PTR Video Demo](https://youtu.be/lVwRlD7dBPY)

---

## Download & Installation

PTR is available as a standalone desktop application for macOS and Windows. These versions allow users to operate PTR without installing Python, Django, or other development dependencies.

### Download PTR

[**Download PTR for macOS and Windows**](https://drive.google.com/drive/folders/16sGb9UFfhrLdZPnBLMBeR6rK9E0CnJdQ?usp=drive_link)

Choose the version corresponding to your operating system.

**Security Notice:** Because PTR is distributed outside the official app stores, your computer may display a security warning when downloading or opening the application. These warnings can occur with unsigned applications. Only proceed if you downloaded PTR from the link provided above and trust the source.

### macOS

1. Download `PTR_macOS.zip` from Google Drive.
2. Extract the ZIP file.
3. Open the extracted folder and locate `PTR.app`.
4. Move `PTR.app` to your Applications folder for convenient access.
5. Open the Applications folder and double-click `PTR.app` to launch PTR.

If macOS displays a security warning, you may need to confirm that you want to open the application. If macOS prevents the application from opening, you can review the available options under **System Settings > Privacy & Security**. Only override security restrictions if you are certain the application came from the trusted download link above.

**Creating a Desktop Alias (Optional):**

You can create a desktop alias for quicker access to PTR without moving the application itself:

1. Open your Applications folder in Finder.
2. Right-click `PTR.app` and select **Make Alias**.
3. Drag the newly created alias to your desktop.

Double-click the desktop alias to launch PTR. The original application remains in your Applications folder.

### Windows

1. Download `PTR_Windows.zip` from Google Drive.
2. Right-click the ZIP file and select **Extract All**.
3. Open the extracted `PTR` folder.
4. Double-click `PTR.exe` to launch PTR.

**Important:** Keep `PTR.exe` inside the `PTR` folder alongside the `_internal` folder. The application depends on these bundled files and will not run correctly if the executable is moved elsewhere.

If Windows displays a Microsoft Defender SmartScreen warning, it may be because PTR is an unsigned application without an established reputation. Only proceed if you downloaded PTR from the link provided above and trust the source. If you choose to proceed, the warning may provide a **More info** option followed by **Run anyway**.

**Creating a Desktop Shortcut (Optional):**

You can create a desktop shortcut for quicker access without moving the application files:

1. Inside the extracted `PTR` folder, right-click `PTR.exe`.
2. On Windows 11, select **Show more options** if necessary.
3. Select **Send to > Desktop (create shortcut)**.

The shortcut will appear on your desktop. Double-click it to launch PTR. Keep the original `PTR.exe` and `_internal` folder together in the extracted `PTR` folder.

### Demo Account

PTR includes a demo account with prepopulated activity history, allowing users to explore the application's tracking and analytics features without creating a new account.

- **Username:** `demo`
- **Password:** `dumbledore`

You can also register your own account to begin tracking activities from scratch.

---

## Features

PTR was developed around the idea of measuring productivity and temptation through time tracking. Rather than relying on subjective impressions of how productive a day has been, the application provides a way to quantify how time is divided between productive activities and potential distractions. This creates a consistent basis for examining productivity over time.

What distinguishes PTR from a conventional CRUD application is the combination of interconnected systems required to transform raw activity records into meaningful productivity analytics. The application collects time-based activity data, validates and stores it, processes it into productivity and temptation percentages, and presents the results through interactive visualizations across multiple time periods.

### Account Management

PTR uses Django's built-in authentication functionality to allow users to register, log in, and log out. During registration, users provide a username, email address, and password. Newly registered users are automatically logged in and redirected to a profile setup page.

Each user has an associated `Profile` model where they can record personal values, short-term and long-term goals, and expectations for using PTR. This information serves as a personal reference and can be updated at any time. A settings dropdown menu provides convenient access to profile management and logout options.

User-specific data is maintained throughout the application by filtering database queries according to the currently authenticated user, ensuring that each user's profile and activity history remain associated with their own account.

### Activity Tracking

Users can record their daily activities, enter the estimated duration spent on each, and assign each activity to either *P* (Productive) or *T* (Temptation). Durations must be entered in 15-minute increments, with a minimum of 15 minutes, and the combined duration of all activities cannot exceed 24 hours. Users can also select the *Rather Not Say* option when they prefer not to disclose a specific activity.

The **Add Entry** button adds an activity to the day's pending entries without immediately saving it to the database. Users can add multiple activities and edit or delete pending entries before selecting the **Track** button, which submits and permanently saves all pending entries for that day. Each day can only be tracked once, and submitted entries cannot be edited or deleted.

Before submission, JavaScript stores pending activities in the browser's `localStorage`, using a separate storage key for each user account. This allows users to navigate away from the tracking page without losing unsubmitted entries while keeping pending activities separate between accounts.

If users return on a later date with entries still pending, PTR displays a dialog offering three options: finish tracking the previous entries, submit them for their original date, or discard them and begin a new tracking session for the current day.

Before tracking, the application validates that activities have been entered, their combined duration does not exceed 24 hours, and the selected date has not already been tracked. Once these checks pass, Django saves the daily record and its associated activities using `transaction.atomic()`. This ensures that the database operations are treated as a single transaction, preventing partially saved daily records if an error occurs.

### Activity History

Users can explore their previously tracked activity history by switching between four time periods: Day, Week, Month, and Year. Navigation arrows allow users to move backward and forward through their history, with each view displaying the corresponding date or date range.

PTR provides four visualization modes, each suited to its respective time period. JavaScript and Chart.js dynamically generate interactive charts that display productivity and temptation percentages. Users can examine changes in activity patterns, compare productive and temptation time, and monitor overall productivity across their tracking history.

When a user changes the selected date or time period, JavaScript uses the Fetch API to request updated data from Django. Django returns the requested information in JSON format, allowing the charts to update without requiring a full-page reload.

For the Week, Month, and Year views, Django uses `prefetch_related()` to retrieve relevant daily records and associated activities while reducing unnecessary database queries.

In the Year view, PTR displays a Year PTR representing the productivity and temptation ratio for the selected year, alongside an Overall PTR representing the ratio across the user's entire tracking history. The Overall PTR is calculated using database-level aggregation to determine total tracked duration and productive duration, avoiding the need to retrieve every individual activity record for this calculation.

### Database Design

PTR uses a custom `User` model extending Django's built-in `AbstractUser`. Each user has an associated `Profile` model containing personal values, goals, and expectations.

The `Day` model connects each user to a specific calendar date, while the `Entry` model stores individual activities, their durations, and their P/T categories. A database uniqueness constraint on the combination of user and date prevents duplicate daily records for the same user.

This structure maintains the relationship between users, their daily tracking records, and the activities associated with each day.

### Time Zone Support

PTR accommodates users in different time zones so that activity tracking and calendar dates reflect their local time.

JavaScript detects the browser's time zone using the `Intl.DateTimeFormat` API and sends it to Django. Django validates the time zone using Python's `ZoneInfo` and stores it in the user's session. Custom middleware retrieves and activates the stored time zone for each request.

### Responsive Design

PTR features a responsive layout that adapts to different screen sizes, including desktop computers, tablets, and mobile devices. The interface adjusts its layout and content positioning to maintain usability across different devices.

---

## Developer Setup

PTR was developed using Python, Django, JavaScript, HTML, and CSS. Developers can run the Django application locally using the source code.

### Prerequisites

- Python 3
- Git (if cloning the repository)

### Getting Started

1. **Clone the repository or download the source code.**

2. **Navigate to the Project Directory:** Open a terminal and navigate to the downloaded project directory, which contains `manage.py` and `requirements.txt`.

3. **Create a virtual environment.**

   macOS/Linux:

   ```bash
   python3 -m venv venv
   ```

   Windows:

   ```powershell
   py -m venv venv
   ```

4. **Activate the virtual environment.**

   macOS/Linux:

   ```bash
   source venv/bin/activate
   ```

   Windows PowerShell:

   ```powershell
   .\venv\Scripts\Activate.ps1
   ```

   Windows Command Prompt:

   ```bat
   venv\Scripts\activate.bat
   ```

5. **Install the required dependencies.**

   ```bash
   python -m pip install -r requirements.txt
   ```

6. **Apply database migrations.**

   ```bash
   python manage.py migrate
   ```

7. **Start the development server.**

   ```bash
   python manage.py runserver
   ```

8. **Open PTR in your browser.**

   Navigate to: http://127.0.0.1:8000/

---

## Project Structure

The project is organized into two main Django applications: `final_project`, which contains the project configuration, and `ptr`, which contains the main application code.

```text
ptr/
├── final_project/
│   ├── settings.py
│   └── urls.py
├── ptr/
│   ├── migrations/
│   ├── static/
│   │   └── ptr/
│   │       ├── images/
│   │       ├── ptr.js
│   │       └── styles.css
│   ├── templates/
│   │   └── ptr/
│   │       ├── history.html
│   │       ├── home.html
│   │       ├── index.html
│   │       ├── layout.html
│   │       ├── login.html
│   │       ├── profile.html
│   │       ├── register.html
│   │       ├── setup.html
│   │       └── track.html
│   ├── admin.py
│   ├── middleware.py
│   ├── models.py
│   ├── tests.py
│   ├── urls.py
│   ├── utils.py
│   └── views.py
├── manage.py
├── README.md
├── requirements.txt
└── starter_db.sqlite3
```

- **`settings.py`** – Contains the main Django project configuration, including installed applications, middleware, database settings, templates, authentication, and static files.

- **`final_project/urls.py`** – Defines the project's top-level URL configuration and includes the URL patterns defined in the `ptr` application, while routing administrative requests to Django's admin interface.

- **`migrations/`** – Contains the files Django uses to keep the database structure up to date as the application changes.

- **`images/`** – Contains the custom PTR logo and original illustrations created for use throughout the application.

- **`ptr.js`** – Handles the application's JavaScript functionality, including activity tracking, saving pending entries in the browser, and updating the history charts. It also manages date navigation, form validation, and communication with Django.

- **`styles.css`** – Contains the application's custom styling, including page layouts, colors, typography, buttons, navigation, and chart positioning. It also includes responsive adjustments for different screen sizes.

- **`history.html`** – Displays the user's activity history through interactive charts, with options to switch between Day, Week, Month, and Year views. It also displays the user's overall PTR and allows navigation through previously tracked dates.

- **`home.html`** – Displays the main page for logged-in users, introducing the app's features and explaining how to navigate between its different sections.

- **`index.html`** – Displays the welcome page, introducing PTR and providing links for users to register or log in.

- **`layout.html`** – Provides the shared page layout, including the navigation bar, links to the application's main pages, and references to the CSS and JavaScript files used throughout PTR.

- **`login.html`** – Displays the login form, allowing existing users to access their accounts.

- **`profile.html`** – Displays the user's values, goals, and expectations, and allows them to edit and update this information.

- **`register.html`** – Displays the registration form for new users to create an account.

- **`setup.html`** – Provides the form new users complete after registration to record their personal values, goals, and expectations.

- **`track.html`** – Displays the activity tracking page, where users can add activities, enter their durations, and categorize them as productive or temptation before submitting their daily entries. After tracking, the page displays the day's productivity and temptation percentages.

- **`admin.py`** – Registers the `Day`, `Entry`, `Profile`, and `User` models with Django's admin interface, allowing administrators to view and manage their records through the admin site.

- **`middleware.py`** – Defines the custom `UserTimezoneMiddleware`, which retrieves and activates the user's stored time zone for each request. If no valid time zone is available, Django's default time zone (UTC) is used.

- **`models.py`** – Defines the application's four database models: `User`, `Profile`, `Day`, and `Entry`. It also includes field validation, database constraints, string representations, and an `Entry.serialize()` method for preparing activity records for JSON responses.

- **`tests.py`** – Contains automated tests for PTR's functionality, including productivity calculations, entry creation, data validation, user data separation, and login protection.

- **`ptr/urls.py`** – Defines the application's URL patterns, connecting incoming requests to their corresponding view functions in `views.py`.

- **`utils.py`** – Contains the `calculate_todays_ptr()` helper function, which calculates the productivity and temptation percentages for a given day. It is called by the `track()` view when displaying a day's PTR.

- **`views.py`** – Contains the application's main view functions, handling user authentication, profile management, activity tracking, and historical productivity analytics. It processes form submissions, validates user input, interacts with the database, and supplies data to the application's templates and JavaScript.

- **`manage.py`** – Provides the command-line utility for managing the Django application, including running the development server and applying database migrations.

- **`README.md`** – Provides an overview of PTR, its features, installation instructions, and project documentation.

- **`requirements.txt`** – Lists the Python packages required to run the application.

---

## Credits & Authorship

- **Creator:** Tommy Mantra
- **Course:** CS50W Final Project (2026)
- **Original Work:** Application code, PTR logo, and illustrations.

> PTR © 2026 by Tommy Mantra. All rights reserved.
