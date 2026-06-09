from django.contrib import admin
from .models import Meeting, Invitations, Message, Minutes


@admin.register(Meeting)
class MeetingAdmin(admin.ModelAdmin):
    list_display = ['name', 'chairperson', 'status', 'starting', 'room_id']
    list_filter = ['status']
    search_fields = ['name', 'room_id']


@admin.register(Invitations)
class InvitationsAdmin(admin.ModelAdmin):
    list_display = ['meeting', 'get_jina', 'get_email', 'position', 'status', 'email_sent', 'created_at']
    list_filter = ['status', 'email_sent']


@admin.register(Message)
class MessageAdmin(admin.ModelAdmin):
    list_display = ['user', 'meeting', 'timestamp']


@admin.register(Minutes)
class MinutesAdmin(admin.ModelAdmin):
    list_display = ['meeting', 'author', 'created_at']
    search_fields = ['meeting__name', 'author__username']
