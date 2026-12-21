from django.urls import path
from . import views

urlpatterns = [
    path("", views.index, name="index"),
    path("history", views.history, name="history"),
    path("home", views.home, name="home"),
    path("login", views.login_view, name="login"),
    path("logout", views.logout_view, name="logout"),
    path("profile/<str:username>", views.profile, name="profile"),
    path("profile/<str:username>/edit", views.edit_profile, name="edit_profile"),
    path("register", views.register, name="register"),
    path("setup", views.setup, name="setup"),
    path("set_timezone", views.set_timezone, name="set_timezone"),
    path("track", views.track, name="track")
]
