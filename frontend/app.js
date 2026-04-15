const { Room, RoomEvent, ParticipantEvent, DataPacket_Kind } = window.LivekitClient;

let room;
let localParticipant;
let participants = new Map();
let currentUserName = '';

// DOM Elements
const joinSection = document.getElementById('joinSection');
const callSection = document.getElementById('callSection');
const errorSection = document.getElementById('errorSection');

const nameInput = document.getElementById('nameInput');
const roomInput = document.getElementById('roomInput');
const passwordInput = document.getElementById('passwordInput');
const joinBtn = document.getElementById('joinBtn');

const localVideo = document.getElementById('localVideo');
const remoteParticipants = document.getElementById('remoteParticipants');
const roomInfo = document.getElementById('roomInfo');
const participantCount = document.getElementById('participantCount');

const cameraBtn = document.getElementById('cameraBtn');
const micBtn = document.getElementById('micBtn');
const hangupBtn = document.getElementById('hangupBtn');

// Chat Elements
const messagesContainer = document.getElementById('messagesContainer');
const messageInput = document.getElementById('messageInput');
const imageInput = document.getElementById('imageInput');
const uploadImageBtn = document.getElementById('uploadImageBtn');
const sendBtn = document.getElementById('sendBtn');
const imagePreviewContainer = document.getElementById('imagePreviewContainer');
const toggleChatBtn = document.getElementById('toggleChatBtn');

const errorMessage = document.getElementById('errorMessage');
const retryBtn = document.getElementById('retryBtn');

let selectedImages = [];

// Event Listeners
joinBtn.addEventListener('click', joinRoom);
cameraBtn.addEventListener('click', toggleCamera);
micBtn.addEventListener('click', toggleMic);
hangupBtn.addEventListener('click', leaveRoom);
retryBtn.addEventListener('click', () => showSection('join'));

sendBtn.addEventListener('click', sendMessage);
messageInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        sendMessage();
    }
});
uploadImageBtn.addEventListener('click', () => imageInput.click());
imageInput.addEventListener('change', handleImageSelect);
toggleChatBtn.addEventListener('click', toggleChatPanel);

// ─────────────────────────────────────────────
//  JOIN ROOM
// ─────────────────────────────────────────────
async function joinRoom() {
    const name = nameInput.value.trim();
    const roomName = roomInput.value.trim() || 'test-room';
    const password = passwordInput.value;

    if (!name) {
        alert('Please enter your name');
        return;
    }
    if (!password) {
        alert('Please enter the room password');
        return;
    }

    joinBtn.disabled = true;
    joinBtn.textContent = 'Connecting...';

    try {
        // ✅ FIX: Use correct backend URL
        const res = await fetch('http://localhost:3000/api/token', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ roomName, userName: name, password }),
        });

        // ✅ FIX: Handle non-JSON safely
        if (!res.ok) {
            const text = await res.text();
            throw new Error(text || 'Failed to get token');
        }

        const data = await res.json();
        const { token, serverUrl } = data;

        currentUserName = name;

        showSection('call');

        room = new Room();

        room.on(RoomEvent.ParticipantConnected, onParticipantConnected);
        room.on(RoomEvent.ParticipantDisconnected, onParticipantDisconnected);
        room.on(RoomEvent.DataReceived, onDataReceived);
        room.on(RoomEvent.Disconnected, () => leaveRoom());

        await room.connect(serverUrl, token, {
            audio: true,
            video: { resolution: { width: 640, height: 480 } },
            simulcast: false,
        });

        localParticipant = room.localParticipant;

        await setupLocalVideo();
        updateRoomInfo(roomName, name);
        updateParticipantCount();
        addSystemMessage('You joined the room');

        room.remoteParticipants.forEach(p => addParticipant(p));

    } catch (error) {
        console.error('Failed to join room:', error);
        showError(error.message);
    } finally {
        joinBtn.disabled = false;
        joinBtn.textContent = 'Join Room';
    }
}

// ─────────────────────────────────────────────
//  LOCAL VIDEO
// ─────────────────────────────────────────────
async function setupLocalVideo() {
    try {
        const stream = await navigator.mediaDevices.getUserMedia({
            audio: true,
            video: { width: 640, height: 480 },
        });
        localVideo.srcObject = stream;
        localVideo.play();
    } catch (error) {
        console.warn('Could not access local video:', error);
    }
}

// ─────────────────────────────────────────────
//  PARTICIPANT EVENTS
// ─────────────────────────────────────────────
function onParticipantConnected(participant) {
    addParticipant(participant);
    addSystemMessage(`${participant.name || participant.identity} joined`);
}

function onParticipantDisconnected(participant) {
    removeParticipant(participant.sid);
    addSystemMessage(`${participant.name || participant.identity} left`);
}

function onDataReceived(payload, participant) {
    try {
        const decoder = new TextDecoder();
        const message = JSON.parse(decoder.decode(payload));

        if (message.type === 'chat') {
            displayMessage(message.user, message.text, 'other');
        } else if (message.type === 'image') {
            displayImageMessage(message.user, message.data, 'other');
        }
    } catch (error) {
        console.error('Error processing data packet:', error);
    }
}

function attachTrack(track, videoEl) {
    if (track.kind === 'video') {
        videoEl.srcObject = new MediaStream([track.mediaStreamTrack]);
        videoEl.play();
    }

    if (track.kind === 'audio') {
        const audioEl = document.createElement('audio');
        audioEl.srcObject = new MediaStream([track.mediaStreamTrack]);
        audioEl.autoplay = true;
        audioEl.playsInline = true;
        audioEl.muted = false;

        audioEl.play().catch(() => {
            console.log('Autoplay blocked');
        });

        document.body.appendChild(audioEl);
    }
}

// ─────────────────────────────────────────────
//  PARTICIPANT RENDERING
// ─────────────────────────────────────────────
function addParticipant(participant) {
    if (participants.has(participant.sid)) return;

    const card = document.createElement('div');
    card.className = 'participant-card';
    card.id = `participant-${participant.sid}`;

    const video = document.createElement('video');
    video.autoplay = true;
    video.playsinline = true;
    video.style.cssText = 'width:100%;height:100%;object-fit:cover;';

    const label = document.createElement('div');
    label.className = 'participant-label';
    label.textContent = participant.name || participant.identity || 'Guest';

    card.appendChild(video);
    card.appendChild(label);
    remoteParticipants.appendChild(card);

    participants.set(participant.sid, { element: card, video });

    // Subscribe to existing tracks
    participant.trackPublications.forEach((pub) => {
    if (pub.track) {
        attachTrack(pub.track, video);
    }
});

   participant.on(ParticipantEvent.TrackSubscribed, (track) => {
    attachTrack(track, video);
});

    updateParticipantCount();
}

function removeParticipant(sid) {
    const p = participants.get(sid);
    if (p) {
        p.element.remove();
        participants.delete(sid);
    }
    updateParticipantCount();
}

// ─────────────────────────────────────────────
//  CHAT
// ─────────────────────────────────────────────
async function sendMessage() {
    const text = messageInput.value.trim();
    if (!text && selectedImages.length === 0) return;
    if (!room) return;

    try {
        if (text) {
            const msg = { type: 'chat', user: currentUserName, text, timestamp: new Date().toLocaleTimeString() };
            const data = new TextEncoder().encode(JSON.stringify(msg));
            await room.localParticipant.publishData(data, { reliable: true });
            displayMessage(currentUserName, text, 'own');
        }

        for (const imageData of selectedImages) {
            const msg = { type: 'image', user: currentUserName, data: imageData, timestamp: new Date().toLocaleTimeString() };
            const data = new TextEncoder().encode(JSON.stringify(msg));
            await room.localParticipant.publishData(data, { reliable: true });
            displayImageMessage(currentUserName, imageData, 'own');
        }

        messageInput.value = '';
        selectedImages = [];
        imagePreviewContainer.innerHTML = '';
        scrollToBottom();
    } catch (error) {
        console.error('Error sending message:', error);
    }
}

function handleImageSelect(event) {
    Array.from(event.target.files).forEach(file => {
        const reader = new FileReader();
        reader.onload = (e) => {
            const imageData = e.target.result;
            selectedImages.push(imageData);
            const preview = document.createElement('div');
            preview.className = 'image-preview';
            preview.innerHTML = `
                <img src="${imageData}" />
                <button class="image-preview-remove" onclick="removeImagePreview(${selectedImages.length - 1})">✕</button>
            `;
            imagePreviewContainer.appendChild(preview);
        };
        reader.readAsDataURL(file);
    });
    imageInput.value = '';
}

window.removeImagePreview = function(index) {
    selectedImages.splice(index, 1);
    imagePreviewContainer.innerHTML = '';
    selectedImages.forEach((img, i) => {
        const preview = document.createElement('div');
        preview.className = 'image-preview';
        preview.innerHTML = `
            <img src="${img}" />
            <button class="image-preview-remove" onclick="removeImagePreview(${i})">✕</button>
        `;
        imagePreviewContainer.appendChild(preview);
    });
};

function displayMessage(user, text, type) {
    const div = document.createElement('div');
    div.className = `message ${type}`;
    div.innerHTML = `
        <div class="message-sender">${user}</div>
        <div>${escapeHtml(text)}</div>
        <div class="message-time">${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</div>
    `;
    messagesContainer.appendChild(div);
    scrollToBottom();
}

function displayImageMessage(user, imageData, type) {
    const div = document.createElement('div');
    div.className = `message ${type}`;
    const img = document.createElement('img');
    img.src = imageData;
    img.className = 'message-image';
    img.onclick = () => window.open(imageData, '_blank');
    div.innerHTML = `<div class="message-sender">${user}</div>`;
    div.appendChild(img);
    div.innerHTML += `<div class="message-time">${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</div>`;
    messagesContainer.appendChild(div);
    scrollToBottom();
}

function addSystemMessage(text) {
    const div = document.createElement('div');
    div.className = 'message';
    div.style.cssText = 'background:rgba(255,255,255,0.05);font-size:12px;font-style:italic;align-self:center;';
    div.textContent = text;
    messagesContainer.appendChild(div);
    scrollToBottom();
}

function scrollToBottom() {
    messagesContainer.scrollTop = messagesContainer.scrollHeight;
}

function toggleChatPanel() {
    const chatPanel = document.querySelector('.chat-panel');
    chatPanel.style.display = chatPanel.style.display === 'none' ? 'flex' : 'none';
}

// ─────────────────────────────────────────────
//  CONTROLS
// ─────────────────────────────────────────────
async function toggleCamera() {
    if (!localParticipant) return;

    const videoPub = Array.from(localParticipant.videoTrackPublications.values())[0];

    const enabled = videoPub && !videoPub.isMuted;

    await localParticipant.setCameraEnabled(!enabled);

    cameraBtn.classList.toggle('camera-on', !enabled);
    cameraBtn.classList.toggle('camera-off', enabled);
}

async function toggleMic() {
    if (!localParticipant) return;

    const audioPub = Array.from(localParticipant.audioTrackPublications.values())[0];

    const enabled = audioPub && !audioPub.isMuted;

    await localParticipant.setMicrophoneEnabled(!enabled);

    micBtn.classList.toggle('mic-on', !enabled);
    micBtn.classList.toggle('mic-off', enabled);
}
async function leaveRoom() {
    if (room) { room.disconnect(); room = null; }
    if (localVideo.srcObject) {
        localVideo.srcObject.getTracks().forEach(t => t.stop());
        localVideo.srcObject = null;
    }
    participants.forEach(p => p.element.remove());
    participants.clear();
    messagesContainer.innerHTML = '';
    selectedImages = [];
    imagePreviewContainer.innerHTML = '';
    showSection('join');
}

// ─────────────────────────────────────────────
//  HELPERS
// ─────────────────────────────────────────────
function updateRoomInfo(roomName, userName) {
    roomInfo.textContent = `Room: ${roomName} | You: ${userName}`;
}

function updateParticipantCount() {
    participantCount.textContent = `Participants: ${participants.size + 1}`;
}

function showSection(section) {
    joinSection.classList.add('hidden');
    callSection.classList.add('hidden');
    errorSection.classList.add('hidden');
    if (section === 'join') joinSection.classList.remove('hidden');
    else if (section === 'call') callSection.classList.remove('hidden');
    else if (section === 'error') errorSection.classList.remove('hidden');
}

function showError(message) {
    errorMessage.textContent = message;
    showSection('error');
}

function escapeHtml(str) {
    return str.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

document.addEventListener('DOMContentLoaded', () => showSection('join'));