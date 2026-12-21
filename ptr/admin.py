from django.contrib import admin

# Register your models here.
from .models import Day, Entry, Profile, User

admin.site.register(Day)
admin.site.register(Entry)
admin.site.register(Profile)
admin.site.register(User)
