from datetime import date
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.core.exceptions import ValidationError
from django.test import TestCase
from django.urls import reverse

from .models import Day, Entry
from .utils import calculate_todays_ptr


class PTRTests(TestCase):

    def setUp(self):
        # create test user
        self.user = get_user_model().objects.create_user(
            username="testuser",
            password="testpassword"
        )

        # create test day for that user
        self.day = Day.objects.create(
            user=self.user,
            date=date(2026, 1, 1)
        )


    def test_ptr_calculation(self):
        # create productive entry
        Entry.objects.create(
            day=self.day,
            activity="programming",
            category="P",
            duration=Decimal("1.50")
        )

        # create temptation entry
        Entry.objects.create(
            day=self.day,
            activity="gaming",
            category="T",
            duration=Decimal("0.50")
        )

        # calculate today's PTR
        ptr = calculate_todays_ptr(self.day)

        # check that the PTR is correct
        self.assertEqual(ptr["productivity"], 75)
        self.assertEqual(ptr["temptation"], 25)


    def test_productive_entry_creation(self):
        # create productive entry
        entry = Entry.objects.create(
            day=self.day,
            activity="programming",
            category="P",
            duration=Decimal("1.50")
        )

        # check that the entry was created
        self.assertEqual(entry.activity, "programming")
        self.assertEqual(entry.category, "P")
        self.assertEqual(entry.duration, Decimal("1.50"))

        # check that the entry is associated with the correct day
        self.assertEqual(entry.day, self.day)


    def test_temptation_entry_creation(self):
        # create temptation entry
        entry = Entry.objects.create(
            day=self.day,
            activity="gaming",
            category="T",
            duration=Decimal("0.75")
        )

        # check that the entry was created
        self.assertEqual(entry.activity, "gaming")
        self.assertEqual(entry.category, "T")
        self.assertEqual(entry.duration, Decimal("0.75"))

        # check that the entry is associated with the correct day
        self.assertEqual(entry.day, self.day)


    def test_entry_duration_validation(self):
        # create an entry with an invalid duration
        entry = Entry(
            day=self.day,
            activity="programming",
            category="P",
            duration=Decimal("0.10")
        )

        # check that duration fails validation because it's below the 15-minute minimum
        with self.assertRaises(ValidationError):
            entry.full_clean()


    # verify each user has their own Day records
    def test_user_data_isolation(self):
        # create second test user
        second_user = get_user_model().objects.create_user(
            username="seconduser",
            password="secondpassword"
        )

        # create day for second user
        second_day = Day.objects.create(
            user=second_user,
            date=date(2026, 1, 2)
        )

        # check that each user only has access to their own days
        self.assertEqual(self.user.user_days.count(), 1)
        self.assertEqual(second_user.user_days.count(), 1)

        # check that each user's day belongs to them
        self.assertEqual(self.user.user_days.first(), self.day)
        self.assertEqual(second_user.user_days.first(), second_day)


    def test_track_requires_login(self):
        # attempt to access the tracking page without logging in
        response = self.client.get(reverse("track"))

        # check that the user is redirected to the login page
        self.assertEqual(response.status_code, 302)
