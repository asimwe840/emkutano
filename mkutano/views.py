from django.shortcuts import render, redirect, get_object_or_404
from django.contrib.auth.decorators import login_required
from django.contrib import messages
from django.utils import timezone
from django.contrib.auth.models import User
from django.core.mail import send_mail
from .models import Meeting, Minutes, Invitations
import uuid


def token_join_page(request):
    if request.user.is_authenticated:
        token = request.session.pop('pending_token', None)
        if token:
            return redirect('join_via_token', token=token)
    return render(request, 'mkutano/token_join.html')


def ukurasa_mkuu(request):
    if request.user.is_authenticated:
        return redirect('dashboard')
    return render(request, 'mkutano/home.html')


@login_required
def dashibodi(request):
    mikutano_yangu = Meeting.objects.filter(chairperson=request.user).order_by('-created_at')[:5]
    mikutano_nimealikwa = request.user.meetings_participated.filter(
        status__in=['waiting', 'continues']
    ).order_by('-starting')[:5]
    mikutano_inayoendelea = Meeting.objects.filter(status='continues').order_by('-starting')[:3]
    context = {
        'mikutano_yangu': mikutano_yangu,
        'mikutano_nimealikwa': mikutano_nimealikwa,
        'mikutano_inayoendelea': mikutano_inayoendelea,
        'total_meetings': Meeting.objects.filter(chairperson=request.user).count(),
    }
    return render(request, 'mkutano/dashboard.html', context)


@login_required
def orodha_mikutano(request):
    mikutano = (
        Meeting.objects.filter(chairperson=request.user) |
        Meeting.objects.filter(participants=request.user)
    ).distinct().order_by('-created_at')
    return render(request, 'mkutano/list.html', {'mikutano': mikutano})


@login_required
def unda_mkutano(request):
    if request.method == 'POST':
        name = request.POST.get('name', '').strip()
        description = request.POST.get('description', '')
        starting = request.POST.get('starting')

        if not name:
            messages.error(request, 'Meeting name is required.')
            return render(request, 'mkutano/create.html')

        meeting = Meeting.objects.create(
            name=name,
            description=description,
            chairperson=request.user,
            starting=starting,
            room_id=str(uuid.uuid4())[:8].upper(),
        )
        messages.success(request, f'Meeting "{name}" created! Now invite participants.')
        return redirect('manage_invites', meeting_id=meeting.id)

    return render(request, 'mkutano/create.html')


@login_required
def maelezo_mkutano(request, meeting_id):
    meeting = get_object_or_404(Meeting, id=meeting_id)
    mialiko = meeting.invitations.all()
    return render(request, 'mkutano/details.html', {
        'meeting': meeting,
        'mialiko': mialiko,
    })


@login_required
def anza_mkutano(request, meeting_id):
    meeting = get_object_or_404(Meeting, id=meeting_id)
    if request.user == meeting.chairperson and meeting.status == 'waiting':
        meeting.status = 'continues'
        meeting.starting = timezone.now()
        meeting.save()
        messages.success(request, 'Meeting started!')
    return redirect('room_meeting', meeting_id=meeting_id)


@login_required
def chumba_mkutano(request, meeting_id):
    meeting = get_object_or_404(Meeting, id=meeting_id)
    is_chair = request.user == meeting.chairperson
    is_participant = request.user in meeting.participants.all()

    if not (is_chair or is_participant or request.user.is_staff):
        messages.error(request, 'You do not have permission to join this meeting.')
        return redirect('list_meetings')

    chat_history = meeting.messages.select_related('user').order_by('timestamp')[:100]

    return render(request, 'mkutano/room.html', {
        'meeting': meeting,
        'ni_mwenyekiti': is_chair,
        'mtumiaji_id': request.user.id,
        'mtumiaji_jina': request.user.get_full_name() or request.user.username,
        'chat_history': chat_history,
        'mialiko': meeting.invitations.all(),
    })


@login_required
def maliza_mkutano(request, meeting_id):
    meeting = get_object_or_404(Meeting, id=meeting_id, chairperson=request.user)
    if request.method == 'POST':
        meeting.status = 'finished'
        meeting.ending = timezone.now()
        meeting.save()
        content = request.POST.get('content', '')
        decisions = request.POST.get('decisions', '')
        if content:
            Minutes.objects.create(
                meeting=meeting,
                content=content,
                decisions=decisions,
                author=request.user,
            )
        messages.success(request, 'Meeting ended successfully!')
        return redirect('dashboard')
    return render(request, 'mkutano/finish.html', {'meeting': meeting})


# ── INVITATION SYSTEM ──────────────────────────────────────────────────────

@login_required
def manage_invites(request, meeting_id):
    meeting = get_object_or_404(Meeting, id=meeting_id, chairperson=request.user)
    mialiko = meeting.invitations.all()
    users = User.objects.exclude(id=request.user.id)
    base_url = request.build_absolute_uri('/')[:-1]
    return render(request, 'mkutano/invitations.html', {
        'meeting': meeting,
        'mialiko': mialiko,
        'users': users,
        'base_url': base_url,
    })


@login_required
def send_invite(request, meeting_id):
    meeting = get_object_or_404(Meeting, id=meeting_id, chairperson=request.user)

    if request.method == 'POST':
        invite_type = request.POST.get('invite_type')

        if invite_type == 'user':
            user_ids = request.POST.getlist('user_ids')
            count = 0
            for uid in user_ids:
                try:
                    user = User.objects.get(id=uid)
                    if meeting.invitations.filter(user=user).exists():
                        continue
                    invite = Invitations.objects.create(
                        meeting=meeting,
                        user=user,
                        invited_by=request.user,
                    )
                    meeting.participants.add(user)
                    _send_invite_email(invite, request)
                    count += 1
                except User.DoesNotExist:
                    pass
            messages.success(request, f'{count} invitation(s) sent!')

        elif invite_type == 'email':
            email = request.POST.get('email', '').strip()
            name = request.POST.get('name', '').strip()
            rank = request.POST.get('rank', '').strip()
            if email:
                if meeting.invitations.filter(email=email).exists():
                    messages.warning(request, f'{email} already invited.')
                else:
                    invite = Invitations.objects.create(
                        meeting=meeting,
                        visitor_name=name,
                        email=email,
                        position=rank,
                        invited_by=request.user,
                    )
                    _send_invite_email(invite, request)
                    messages.success(request, f'Invitation sent to {email}!')

        elif invite_type == 'token':
            name = request.POST.get('name', 'Guest').strip()
            rank = request.POST.get('rank', '').strip()
            Invitations.objects.create(
                meeting=meeting,
                visitor_name=name,
                position=rank,
                invited_by=request.user,
            )
            messages.success(request, f'Token link generated for {name}. Copy and share it!')

    return redirect('manage_invites', meeting_id=meeting_id)


@login_required
def delete_invite(request, invite_id):
    invite = get_object_or_404(Invitations, id=invite_id, meeting__chairperson=request.user)
    meeting_id = invite.meeting.id
    if invite.user:
        invite.meeting.participants.remove(invite.user)
    invite.delete()
    messages.success(request, 'Invitation removed.')
    return redirect('manage_invites', meeting_id=meeting_id)


def join_via_token(request, token):
    invite = get_object_or_404(Invitations, token=token)
    meeting = invite.meeting

    if meeting.status == 'finished':
        return render(request, 'mkutano/token_error.html', {
            'error': 'This meeting has already ended.'
        })

    if request.user.is_authenticated:
        meeting.participants.add(request.user)
        if not invite.user:
            invite.user = request.user
        invite.status = 'accepted'
        invite.save()
        messages.success(request, f'You have joined: {meeting.name}')
        return redirect('room_meeting', meeting_id=meeting.id)
    else:
        request.session['guest_token'] = str(token)
        request.session['guest_name'] = invite.get_jina()
        invite.status = 'accepted'
        invite.save()
        return redirect('guest_room', meeting_id=meeting.id)


def guest_room(request, meeting_id):
    meeting = get_object_or_404(Meeting, id=meeting_id)
    guest_token = request.session.get('guest_token')
    guest_name = request.session.get('guest_name', 'Guest')

    if not guest_token:
        messages.error(request, 'Invalid session. Please use your invitation link.')
        return redirect('token_join_page')

    return render(request, 'mkutano/room.html', {
        'meeting': meeting,
        'ni_mwenyekiti': False,
        'mtumiaji_id': f'guest_{guest_token[:8]}',
        'mtumiaji_jina': guest_name,
        'chat_history': [],
        'mialiko': [],
    })


def _send_invite_email(invite, request):
    base_url = request.build_absolute_uri('/')[:-1]
    link = f"{base_url}/join/{invite.token}/"
    email = invite.get_email()
    if not email:
        return
    try:
        send_mail(
            subject=f'[e-Police] Meeting Invitation: {invite.meeting.name}',
            message=f"""Dear {invite.get_jina()},

You have been invited to the following Police meeting:

Meeting : {invite.meeting.name}
Date    : {invite.meeting.starting.strftime('%d %B %Y, %H:%M')}
Room ID : {invite.meeting.room_id}
Chair   : {invite.meeting.chairperson.get_full_name() or invite.meeting.chairperson.username}

Your personal join link (do not share):
{link}

e-Police Meeting System | Tanzania Police Force
""",
            from_email=None,
            recipient_list=[email],
            fail_silently=True,
        )
        invite.email_sent = True
        invite.save(update_fields=['email_sent'])
    except Exception:
        pass
