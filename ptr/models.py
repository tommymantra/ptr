from django.contrib.auth.models import AbstractUser
from django.core.validators import MinValueValidator, MaxValueValidator, StepValueValidator
from django.db import models
from decimal import Decimal


class User(AbstractUser):
    pass


class Profile(models.Model):
    # references User table, if user deleted --> user's profile data deleted
    user = models.OneToOneField(User, on_delete=models.CASCADE)

    values = models.TextField()
    goals = models.TextField()
    expectations = models.TextField()

    def __str__(self):
        return f"Profile linked to {self.user}"


class Day(models.Model):
    # references User table, if user deleted --> all of user's days deleted
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="user_days")
    date = models.DateField()

    # user + date combination must be unique, each user can only have one Day record per date
    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["user", "date"],
                name="unique_user_date"
            )
        ]

    def __str__(self):
        return f"Day of {self.date} tracked by {self.user}"


class Entry(models.Model):
    # references Day table, if day deleted --> all entries for that day deleted
    day = models.ForeignKey(Day, on_delete=models.CASCADE, related_name="day_entries")
    activity = models.CharField(max_length=40)

    # activity category either 'P' or 'T'
    category = models.CharField(max_length=1, choices=[("P", "Productive"), ("T", "Temptation")])

    # activity duration: min 15 mins, max 24 hrs, 15-min increments
    duration = models.DecimalField(
        max_digits=4, decimal_places=2,
        validators=[
            MinValueValidator(Decimal("0.25")),
            MaxValueValidator(Decimal("24.00")),
            StepValueValidator(Decimal("0.25"))
        ]
    )

    # convert model into Python dict (JsonResponse will convert into JSON later)
    def serialize(self):
        return {
            "id": self.id,
            "day": self.day.date,
            "activity": self.activity,
            "category": self.category,
            "duration": self.duration
        }

    # string representation of entry
    def __str__(self):
        return f"Entry {self.activity} submitted on {self.day}"
