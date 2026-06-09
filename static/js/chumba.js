/**
 * e-Police Conference Room
 * WebRTC + WebSocket + Device Management with Toggles
 */

const confData = document.getElementById('conf-data');
const ROOM_ID  = confData.dataset.chumba;
const MY_ID    = parseInt(confData.dataset.userId || confData.getAttribute('data-user-id') || '0', 10);
const MY_NAME  = confData.dataset.userName;
const IS_CHAIR = confData.dataset.isChair === 'true';

// ── State ──────────────────────────────────────────────────────────────────
let localStream   = null;
let screenStream  = null;
let previewStream = null;
let peers         = {};
let micOn         = true;
let camOn         = true;
let previewCamOn  = true;
let previewMicOn  = true;
let handRaised    = false;
let chatOpen      = true;
let unreadCount   = 0;
let ws            = null;
let devicesLoaded = false;

// ── Timer ──────────────────────────────────────────────────────────────────
const startTime = Date.now();
setInterval(() => {
    const s = Math.floor((Date.now() - startTime) / 1000);
    const el = document.getElementById('timer');
    if (el) el.textContent = [
        String(Math.floor(s / 3600)).padStart(2, '0'),
        String(Math.floor((s % 3600) / 60)).padStart(2, '0'),
        String(s % 60).padStart(2, '0'),
    ].join(':');
}, 1000);

// ── Helpers ────────────────────────────────────────────────────────────────
function showNotif(msg, color = '#1B4F8A') {
    const el = document.getElementById('notif-toast');
    if (!el) return;
    el.textContent = msg;
    el.style.borderLeftColor = color;
    el.classList.add('show');
    setTimeout(() => el.classList.remove('show'), 3500);
}

function showDeviceError(msg) {
    const el = document.getElementById('device-error');
    if (!el) return;
    el.textContent = msg;
    el.style.display = 'block';
}

function hideDeviceError() {
    const el = document.getElementById('device-error');
    if (el) el.style.display = 'none';
}

function esc(t) {
    return String(t)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

function copyText(inputId, msg) {
    const el = document.getElementById(inputId);
    if (!el) return;
    navigator.clipboard.writeText(el.value).then(() => showNotif('✅ ' + msg));
}

function copyTokenLink(link) {
    navigator.clipboard.writeText(link).then(() => showNotif('✅ Token link copied!'));
}

function getPermissionMsg(err) {
    if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError')
        return '⚠️ Permission denied. Click the camera icon in your browser address bar and allow access, then refresh.';
    if (err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError')
        return '⚠️ No camera or microphone found on this device.';
    if (err.name === 'NotReadableError')
        return '⚠️ Camera is in use by another app. Close it and refresh.';
    if (err.name === 'OverconstrainedError')
        return '⚠️ Selected device not available. Try another device.';
    return '⚠️ Could not access camera/mic: ' + err.message;
}

// ── DEVICE SETUP ───────────────────────────────────────────────────────────
async function loadDevices() {
    hideDeviceError();

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        showDeviceError('Browser does not support camera/mic. Use Chrome or Firefox on localhost.');
        showJoinWithoutOption();
        return;
    }

    try {
        // Request permission first — triggers browser popup
        const tmp = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
        tmp.getTracks().forEach(t => t.stop());

        // Now enumerate with labels
        const devices = await navigator.mediaDevices.enumerateDevices();
        const camSel = document.getElementById('select-camera');
        const micSel = document.getElementById('select-mic');
        camSel.innerHTML = '';
        micSel.innerHTML = '';

        let camCount = 0, micCount = 0;
        devices.forEach(d => {
            const opt = document.createElement('option');
            opt.value = d.deviceId;
            opt.textContent = d.label || `Device ${d.deviceId.slice(0, 8)}`;
            if (d.kind === 'videoinput') { camSel.appendChild(opt); camCount++; }
            if (d.kind === 'audioinput') { micSel.appendChild(opt); micCount++; }
        });

        if (!camCount) {
            camSel.innerHTML = '<option value="">No camera found</option>';
        }
        if (!micCount) {
            micSel.innerHTML = '<option value="">No microphone found</option>';
        }

        devicesLoaded = true;

        // Start live preview
        await startPreview();

    } catch (err) {
        console.warn('Device error:', err.name, err.message);
        showDeviceError(getPermissionMsg(err));
        showJoinWithoutOption();
    }
}

async function startPreview() {
    if (previewStream) {
        previewStream.getTracks().forEach(t => t.stop());
        previewStream = null;
    }

    const camId = document.getElementById('select-camera').value;
    const micId = document.getElementById('select-mic').value;

    const constraints = {
        video: camId ? { deviceId: { exact: camId } } : (camId === '' ? false : true),
        audio: micId ? { deviceId: { exact: micId } } : (micId === '' ? false : true),
    };

    // Don't request if both are empty/none
    if (!constraints.video && !constraints.audio) return;

    try {
        previewStream = await navigator.mediaDevices.getUserMedia(constraints);

        const vid = document.getElementById('preview-video');
        if (vid) {
            vid.srcObject = previewStream;
            vid.style.display = previewCamOn ? 'block' : 'none';
        }

        // Apply current toggle states
        previewStream.getVideoTracks().forEach(t => t.enabled = previewCamOn);
        previewStream.getAudioTracks().forEach(t => t.enabled = previewMicOn);

        const avatar = document.getElementById('preview-avatar');
        if (avatar) avatar.style.display = previewCamOn ? 'none' : 'flex';

    } catch (err) {
        console.warn('Preview error:', err.name, err.message);
        showDeviceError(getPermissionMsg(err));
    }
}

function showJoinWithoutOption() {
    const joinBtn = document.getElementById('btn-join-with-media');
    if (joinBtn) {
        joinBtn.textContent = 'Join without Camera/Mic';
        joinBtn.onclick = joinWithoutMedia;
    }
}

// ── PREVIEW TOGGLES (called from HTML onclick) ─────────────────────────────
function togglePreviewCam() {
    previewCamOn = !previewCamOn;

    const btn = document.getElementById('toggle-cam-preview');
    if (btn) {
        btn.classList.toggle('active', previewCamOn);
        btn.classList.toggle('off', !previewCamOn);
        const icon = btn.querySelector('.toggle-emoji');
        if (icon) icon.textContent = previewCamOn ? '📹' : '📵';
    }

    // Toggle track in preview stream
    if (previewStream) {
        previewStream.getVideoTracks().forEach(t => t.enabled = previewCamOn);
    }

    // Show/hide preview video vs avatar
    const vid = document.getElementById('preview-video');
    const avatar = document.getElementById('preview-avatar');
    if (vid) vid.style.display = previewCamOn ? 'block' : 'none';
    if (avatar) avatar.style.display = previewCamOn ? 'none' : 'flex';
}

function togglePreviewMic() {
    previewMicOn = !previewMicOn;

    const btn = document.getElementById('toggle-mic-preview');
    if (btn) {
        btn.classList.toggle('active', previewMicOn);
        btn.classList.toggle('off', !previewMicOn);
        const icon = btn.querySelector('.ptoggle-icon');
        if (icon) icon.textContent = previewMicOn ? '🎙️' : '🔇';
    }

    if (previewStream) {
        previewStream.getAudioTracks().forEach(t => t.enabled = previewMicOn);
    }
}

// Device change → restart preview
document.getElementById('select-camera').addEventListener('change', () => startPreview());
document.getElementById('select-mic').addEventListener('change', () => startPreview());

// ── JOIN HANDLERS ──────────────────────────────────────────────────────────
document.getElementById('btn-join-with-media').addEventListener('click', joinWithMedia);

async function joinWithMedia() {
    const camId = document.getElementById('select-camera').value;
    const micId = document.getElementById('select-mic').value;

    // Stop preview first
    if (previewStream) {
        previewStream.getTracks().forEach(t => t.stop());
        previewStream = null;
    }

    const hasCamera = camId && camId !== '';
    const hasMic    = micId && micId !== '';

    if (!hasCamera && !hasMic) {
        joinWithoutMedia();
        return;
    }

    try {
        localStream = await navigator.mediaDevices.getUserMedia({
            video: hasCamera ? { deviceId: { exact: camId } } : false,
            audio: hasMic    ? { deviceId: { exact: micId } } : false,
        });

        // Apply the toggle choices from before joining
        localStream.getVideoTracks().forEach(t => t.enabled = previewCamOn);
        localStream.getAudioTracks().forEach(t => t.enabled = previewMicOn);

        camOn = previewCamOn;
        micOn = previewMicOn;

        // Show local video
        const localVid = document.getElementById('local-video');
        if (localVid) localVid.srcObject = localStream;

        // Update control bar to reflect initial state
        syncControlBar();

    } catch (err) {
        console.warn('Join with media failed:', err);
        showDeviceError(getPermissionMsg(err));
        return; // Don't close modal — let user see the error
    }

    closeDeviceModal();
}

function joinWithoutMedia() {
    if (previewStream) {
        previewStream.getTracks().forEach(t => t.stop());
        previewStream = null;
    }
    localStream = null;
    camOn = false;
    micOn = false;
    syncControlBar();
    const overlay = document.getElementById('local-video-off');
    if (overlay) overlay.style.display = 'flex';
    closeDeviceModal();
}

function syncControlBar() {
    // Mic button
    const micBtn = document.getElementById('btn-mic');
    if (micBtn) {
        micBtn.classList.toggle('off', !micOn);
        const icon = micBtn.querySelector('.ctrl-icon');
        if (icon) icon.textContent = micOn ? '🎙️' : '🔇';
    }
    const myMicIcon = document.getElementById('my-mic-icon');
    if (myMicIcon) myMicIcon.textContent = micOn ? '🎙️' : '🔇';

    // Cam button
    const camBtn = document.getElementById('btn-cam');
    if (camBtn) {
        camBtn.classList.toggle('off', !camOn);
        const icon = camBtn.querySelector('.ctrl-icon');
        if (icon) icon.textContent = camOn ? '📹' : '📵';
    }
    const myCamIcon = document.getElementById('my-cam-icon');
    if (myCamIcon) myCamIcon.textContent = camOn ? '📹' : '📵';

    // Show/hide local video overlay
    const overlay = document.getElementById('local-video-off');
    if (overlay) overlay.style.display = camOn ? 'none' : 'flex';
}

function closeDeviceModal() {
    const modal = document.getElementById('device-modal');
    if (modal) modal.classList.remove('show');
    connectWebSocket();
}

// ── WEBSOCKET ──────────────────────────────────────────────────────────────
const wsProto = location.protocol === 'https:' ? 'wss:' : 'ws:';

function connectWebSocket() {
    try {
        ws = new WebSocket(`${wsProto}//${location.host}/ws/mkutano/${ROOM_ID}/`);
        ws.onopen    = () => { console.log('WS connected'); showNotif('✅ Connected to meeting'); };
        ws.onmessage = e => { try { handleMessage(JSON.parse(e.data)); } catch (err) { console.error('WS parse error:', err); } };
        ws.onclose   = () => { console.log('WS closed, reconnecting...'); setTimeout(connectWebSocket, 2000); };
        ws.onerror   = e => { console.error('WS error:', e); };
    } catch (e) {
        console.error('WS connect failed:', e);
        setTimeout(connectWebSocket, 3000);
    }
}

function wsSend(data) {
    if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify(data));
    }
}

// ── WEBRTC ─────────────────────────────────────────────────────────────────
const ICE_CONFIG = {
    iceServers: [
        { urls: 'stun:stun.l.google.com:19302' },
        { urls: 'stun:stun1.l.google.com:19302' },
        { urls: 'stun:stun2.l.google.com:19302' },
    ]
};

function createPeer(remoteId, remoteName, initiator) {
    if (peers[remoteId]) return peers[remoteId];

    const pc = new RTCPeerConnection(ICE_CONFIG);
    peers[remoteId] = pc;

    if (localStream) {
        localStream.getTracks().forEach(track => pc.addTrack(track, localStream));
    }

    pc.onicecandidate = e => {
        if (e.candidate) wsSend({
            type: 'webrtc_signal',
            signal: { kind: 'ice', candidate: e.candidate },
            target_user_id: remoteId,
        });
    };

    pc.ontrack = e => {
        if (e.streams && e.streams[0]) addRemoteVideo(remoteId, remoteName, e.streams[0]);
    };

    pc.onconnectionstatechange = () => {
        if (['disconnected', 'failed', 'closed'].includes(pc.connectionState)) {
            removeRemoteVideo(remoteId);
            delete peers[remoteId];
        }
    };

    if (initiator) {
        pc.createOffer()
            .then(offer => pc.setLocalDescription(offer))
            .then(() => wsSend({
                type: 'webrtc_signal',
                signal: { kind: 'offer', sdp: pc.localDescription },
                target_user_id: remoteId,
            }))
            .catch(e => console.error('Offer error:', e));
    }

    return pc;
}

// ── MESSAGE HANDLER ────────────────────────────────────────────────────────
async function handleMessage(msg) {
    const t = msg.type;

    if (t === 'user_joined') {
        if (msg.user_id === MY_ID) return;
        addParticipant(msg.user_id, msg.user_name);
        createPeer(msg.user_id, msg.user_name, true);
        appendSystem(`${msg.user_name} joined the meeting`);
        showNotif(`👤 ${msg.user_name} joined`);
    }

    else if (t === 'user_left') {
        removeParticipant(msg.user_id);
        removeRemoteVideo(msg.user_id);
        if (peers[msg.user_id]) { peers[msg.user_id].close(); delete peers[msg.user_id]; }
        appendSystem(`${msg.user_name} left`);
        showNotif(`${msg.user_name} left`, '#f59e0b');
    }

    else if (t === 'webrtc_signal') {
        if (msg.from_user_id === MY_ID) return;
        const sig = msg.signal;
        let pc = peers[msg.from_user_id];

        if (sig.kind === 'offer') {
            if (!pc) pc = createPeer(msg.from_user_id, msg.from_user_name, false);
            try {
                await pc.setRemoteDescription(new RTCSessionDescription(sig.sdp));
                const answer = await pc.createAnswer();
                await pc.setLocalDescription(answer);
                wsSend({ type: 'webrtc_signal', signal: { kind: 'answer', sdp: pc.localDescription }, target_user_id: msg.from_user_id });
            } catch (e) { console.error('Answer error:', e); }
        }
        else if (sig.kind === 'answer') {
            if (pc) try { await pc.setRemoteDescription(new RTCSessionDescription(sig.sdp)); } catch (e) { console.error(e); }
        }
        else if (sig.kind === 'ice') {
            if (pc && sig.candidate) try { await pc.addIceCandidate(new RTCIceCandidate(sig.candidate)); } catch (e) { }
        }
    }

    else if (t === 'chat_message') {
        const isMe = parseInt(msg.user_id, 10) === MY_ID;
        if (isMe) return; // Already shown locally when sent
        appendChat(msg.message, msg.user_name, false, msg.timestamp);
        if (!chatOpen) {
            unreadCount++;
            const badge = document.getElementById('unread-badge');
            if (badge) { badge.textContent = unreadCount; badge.style.display = 'flex'; }
            showNotif(`💬 ${msg.user_name}: ${msg.message.slice(0, 50)}`);
        }
    }

    else if (t === 'media_state') {
        if (msg.user_id !== MY_ID) updateMediaIcons(msg.user_id, msg.mic_on, msg.cam_on);
    }

    else if (t === 'raise_hand') {
        const tile = document.getElementById(`tile-${msg.user_id}`);
        if (tile) {
            let hand = tile.querySelector('.hand-raised');
            if (msg.raised) {
                if (!hand) { hand = document.createElement('div'); hand.className = 'hand-raised'; hand.textContent = '✋'; tile.appendChild(hand); }
            } else {
                if (hand) hand.remove();
            }
        }
        if (msg.raised && msg.user_id !== MY_ID) showNotif(`✋ ${msg.user_name} raised hand`, '#f59e0b');
    }
}

// ── VIDEO DOM ──────────────────────────────────────────────────────────────
function addRemoteVideo(userId, name, stream) {
    let tile = document.getElementById(`tile-${userId}`);
    if (tile) { const v = tile.querySelector('video'); if (v) v.srcObject = stream; return; }
    const grid = document.getElementById('video-grid');
    if (!grid) return;
    tile = document.createElement('div');
    tile.className = 'video-tile remote-tile';
    tile.id = `tile-${userId}`;
    tile.innerHTML = `
        <video autoplay playsinline></video>
        <div class="video-label"><span>${esc(name)}</span></div>
        <div class="video-off-overlay" style="display:none">
            <div class="avatar-big">${name[0].toUpperCase()}</div>
        </div>`;
    tile.querySelector('video').srcObject = stream;
    grid.appendChild(tile);
}

function removeRemoteVideo(userId) {
    const t = document.getElementById(`tile-${userId}`);
    if (t) t.remove();
}

// ── PARTICIPANTS ───────────────────────────────────────────────────────────
function addParticipant(userId, name) {
    if (document.getElementById(`participant-${userId}`)) return;
    const list = document.getElementById('washiriki-list');
    if (!list) return;
    const li = document.createElement('li');
    li.className = 'participant-item';
    li.id = `participant-${userId}`;
    li.innerHTML = `
        <span class="p-avatar">${name[0].toUpperCase()}</span>
        <span class="p-name">${esc(name)}</span>
        <span class="p-icons">
            <span id="mic-${userId}">🎙️</span>
            <span id="cam-${userId}">📹</span>
        </span>`;
    list.appendChild(li);
    updateCount();
}

function removeParticipant(userId) {
    const el = document.getElementById(`participant-${userId}`);
    if (el) el.remove();
    updateCount();
}

function updateCount() {
    const el = document.getElementById('count-washiriki');
    if (el) el.textContent = document.querySelectorAll('.participant-item').length;
}

function updateMediaIcons(userId, mic, cam) {
    const micEl = document.getElementById(`mic-${userId}`);
    const camEl = document.getElementById(`cam-${userId}`);
    if (micEl) micEl.textContent = mic ? '🎙️' : '🔇';
    if (camEl) camEl.textContent = cam ? '📹' : '📵';
    const overlay = document.querySelector(`#tile-${userId} .video-off-overlay`);
    if (overlay) overlay.style.display = cam ? 'none' : 'flex';
}

// ── CHAT ───────────────────────────────────────────────────────────────────
function appendChat(text, name, isMe, timestamp = '') {
    const box = document.getElementById('chat-messages');
    if (!box) return;
    const d = document.createElement('div');
    d.className = `chat-msg${isMe ? ' me' : ''}`;
    const time = timestamp ? `<span style="opacity:0.4;font-size:0.68rem;margin-left:4px;">${esc(timestamp)}</span>` : '';
    d.innerHTML = `<div class="msg-name">${isMe ? 'You' : esc(name)}${time}</div>
                   <div class="msg-bubble">${esc(text)}</div>`;
    box.appendChild(d);
    box.scrollTop = box.scrollHeight;
}

function appendSystem(text) {
    const box = document.getElementById('chat-messages');
    if (!box) return;
    const d = document.createElement('div');
    d.className = 'chat-system';
    d.textContent = text;
    box.appendChild(d);
    box.scrollTop = box.scrollHeight;
}

function sendChat() {
    const inp = document.getElementById('chat-input');
    if (!inp) return;
    const text = inp.value.trim();
    if (!text) return;
    const now = new Date();
    const ts = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    appendChat(text, MY_NAME, true, ts);
    wsSend({ type: 'chat_message', message: text, timestamp: ts });
    inp.value = '';
}

// ── CONTROL BAR ───────────────────────────────────────────────────────────
document.getElementById('btn-mic').addEventListener('click', function () {
    micOn = !micOn;
    if (localStream) localStream.getAudioTracks().forEach(t => t.enabled = micOn);
    this.classList.toggle('off', !micOn);
    const icon = this.querySelector('.ctrl-icon');
    if (icon) icon.textContent = micOn ? '🎙️' : '🔇';
    const myMic = document.getElementById('my-mic-icon');
    if (myMic) myMic.textContent = micOn ? '🎙️' : '🔇';
    wsSend({ type: 'media_state', mic_on: micOn, cam_on: camOn });
});

document.getElementById('btn-cam').addEventListener('click', function () {
    camOn = !camOn;
    if (localStream) localStream.getVideoTracks().forEach(t => t.enabled = camOn);
    this.classList.toggle('off', !camOn);
    const icon = this.querySelector('.ctrl-icon');
    if (icon) icon.textContent = camOn ? '📹' : '📵';
    const myCam = document.getElementById('my-cam-icon');
    if (myCam) myCam.textContent = camOn ? '📹' : '📵';
    const overlay = document.getElementById('local-video-off');
    if (overlay) overlay.style.display = camOn ? 'none' : 'flex';
    wsSend({ type: 'media_state', mic_on: micOn, cam_on: camOn });
});

document.getElementById('btn-screen').addEventListener('click', async function () {
    if (screenStream) {
        screenStream.getTracks().forEach(t => t.stop());
        screenStream = null;
        this.classList.remove('active');
        const icon = this.querySelector('.ctrl-icon');
        if (icon) icon.textContent = '🖥️';
        if (localStream) {
            const camTrack = localStream.getVideoTracks()[0];
            Object.values(peers).forEach(pc => {
                const s = pc.getSenders().find(s => s.track && s.track.kind === 'video');
                if (s && camTrack) s.replaceTrack(camTrack);
            });
            const localVid = document.getElementById('local-video');
            if (localVid) localVid.srcObject = localStream;
        }
        return;
    }
    try {
        screenStream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
        const track = screenStream.getVideoTracks()[0];
        this.classList.add('active');
        const icon = this.querySelector('.ctrl-icon');
        if (icon) icon.textContent = '⏹️';
        Object.values(peers).forEach(pc => {
            const s = pc.getSenders().find(s => s.track && s.track.kind === 'video');
            if (s) s.replaceTrack(track);
        });
        const localVid = document.getElementById('local-video');
        if (localVid) localVid.srcObject = screenStream;
        track.onended = () => document.getElementById('btn-screen').click();
        showNotif('🖥️ Screen sharing started');
    } catch (e) {
        if (e.name !== 'AbortError' && e.name !== 'NotAllowedError')
            showNotif('Screen share failed: ' + e.message, '#ef4444');
    }
});

document.getElementById('btn-hand').addEventListener('click', function () {
    handRaised = !handRaised;
    this.classList.toggle('active', handRaised);
    this.style.background = handRaised ? 'rgba(245,158,11,0.35)' : '';
    wsSend({ type: 'raise_hand', raised: handRaised });
    const tile = document.getElementById('local-tile');
    if (tile) {
        let hand = tile.querySelector('.hand-raised');
        if (handRaised) {
            if (!hand) { hand = document.createElement('div'); hand.className = 'hand-raised'; hand.textContent = '✋'; tile.appendChild(hand); }
        } else {
            if (hand) hand.remove();
        }
    }
});

document.getElementById('btn-chat').addEventListener('click', function () {
    chatOpen = !chatOpen;
    const sidebar = document.getElementById('chat-sidebar');
    if (window.innerWidth <= 768) {
        sidebar.classList.toggle('visible', chatOpen);
    } else {
        sidebar.classList.toggle('hidden', !chatOpen);
    }
    this.classList.toggle('active', chatOpen);
    if (chatOpen) {
        unreadCount = 0;
        const badge = document.getElementById('unread-badge');
        if (badge) badge.style.display = 'none';
        const msgs = document.getElementById('chat-messages');
        if (msgs) msgs.scrollTop = msgs.scrollHeight;
    }
});
/*
document.getElementById('btn-participants').addEventListener('click', function () {
    const panel = document.getElementById('participants-panel');
    const visible = panel.style.display !== 'none';
    panel.style.display = visible ? 'none' : '';
    this.classList.toggle('active', !visible);
});
*/

document.getElementById('btn-leave').addEventListener('click', () => {
    if (confirm('Leave this meeting?')) { cleanup(); location.href = '/mkutano/'; }
});

document.getElementById('btn-send').addEventListener('click', sendChat);
document.getElementById('chat-input').addEventListener('keydown', e => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendChat(); }
});

// ── CLEANUP ────────────────────────────────────────────────────────────────
function cleanup() {
    if (localStream)   localStream.getTracks().forEach(t => t.stop());
    if (screenStream)  screenStream.getTracks().forEach(t => t.stop());
    if (previewStream) previewStream.getTracks().forEach(t => t.stop());
    Object.values(peers).forEach(pc => pc.close());
    if (ws) ws.close();
}
window.addEventListener('beforeunload', cleanup);

// ── START ──────────────────────────────────────────────────────────────────
loadDevices();
