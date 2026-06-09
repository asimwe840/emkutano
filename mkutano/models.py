from django.db import models
from django.contrib.auth.models import User
import uuid


class Invitations(models.Model):
    """Invitation token for each participant"""
    STATUS_CHOICES = [
        ('pending', 'Pending'),
        ('accepted', 'Accepted'),
        ('declined', 'Declined'),
    ]
    meeting = models.ForeignKey('Meeting', on_delete=models.CASCADE, related_name='invitations')
    token = models.UUIDField(default=uuid.uuid4, unique=True, editable=False)
    user = models.ForeignKey(User, on_delete=models.CASCADE, null=True, blank=True)
    visitor_name = models.CharField(max_length=200, blank=True)
    email = models.EmailField(blank=True)
    position = models.CharField(max_length=100, blank=True, help_text="e.g. SSP, ACP")
    invited_by = models.ForeignKey(User, on_delete=models.CASCADE, related_name='invited_by')
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='pending')
    email_sent = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']

    def get_jina(self):
        if self.user:
            return self.user.get_full_name() or self.user.username
        return self.visitor_name or 'Guest'

    def get_email(self):
        if self.user:
            return self.user.email
        return self.email

    def __str__(self):
        return f"Invite: {self.get_jina()} → {self.meeting.name}"


class Meeting(models.Model):
    STATUS_CHOICES = [
        ('waiting', 'Waiting'),
        ('continues', 'On Going'),
        ('finished', 'Finished'),
    ]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    name = models.CharField(max_length=200)
    description = models.TextField(blank=True)
    chairperson = models.ForeignKey(
        User, on_delete=models.CASCADE, related_name='meetings_chaired'
    )
    participants = models.ManyToManyField(
        User, related_name='meetings_participated', blank=True
    )
    starting = models.DateTimeField()
    ending = models.DateTimeField(null=True, blank=True)
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='waiting')
    room_id = models.CharField(max_length=50, unique=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']

    def get_status_display(self):
        return dict(self.STATUS_CHOICES).get(self.status, self.status)

    def __str__(self):
        return self.name


class Message(models.Model):
    meeting = models.ForeignKey(Meeting, on_delete=models.CASCADE, related_name='messages')
    user = models.ForeignKey(User, on_delete=models.CASCADE)
    message = models.TextField()
    timestamp = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['timestamp']

    def __str__(self):
        return f"{self.user.get_full_name()} - {self.timestamp}"


class Minutes(models.Model):
    meeting = models.ForeignKey(Meeting, on_delete=models.CASCADE, related_name='minutes')
    content = models.TextField()
    decisions = models.TextField(blank=True)
    author = models.ForeignKey(User, on_delete=models.CASCADE)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"Minutes - {self.meeting.name}"
