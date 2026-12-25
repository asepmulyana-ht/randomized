
/**
 * FEIRA PLAYER
 * Audio Playback Engine
 */

const FeiraPlayer = (() => {

    const audio = document.getElementById('audio');

    const state = {
        queue: [],
        currentIndex: -1,
        isPlaying: false,
        shuffle: false,
        repeat: 'off',
        previousVolume: 0.8
    };

    const events = {};

    function emit(event, data = null) {
        events[event]?.forEach(callback => callback(data));
    }

    function on(event, callback) {
        if (!events[event]) events[event] = [];
        events[event].push(callback);
    }

    // FORMAT TIME
    function formatTime(seconds) {
        if (!Number.isFinite(seconds)) return '00:00';

        const minutes = Math.floor(seconds / 60);
        const remaining = Math.floor(seconds % 60);

        return `${String(minutes).padStart(2, '0')}:${String(remaining).padStart(2, '0')}`;
    }

    // CURRENT TRACK
    function currentTrack() {
        return state.queue[state.currentIndex] || null;
    }

    // ADD TRACKS
    
    function addTracks(tracks) {
    
        state.queue.push(...tracks);
    
        emit('queuechange', state.queue);
    
        if (state.currentIndex === -1 && state.queue.length) {
            playTrack(0, false);
        }
    }


    // PLAY TRACK
    async function playTrack(index, autoplay = true) {

        if (index < 0 || index >= state.queue.length) return;

        const track = state.queue[index];

        state.currentIndex = index;

        audio.pause();
        audio.src = track.url;
        audio.load();

        emit('trackchange', track);
        emit('queuechange', state.queue);

        if (autoplay) {
            try {
                await audio.play();
            } catch (error) {
                console.warn('Playback failed:', error);
                state.isPlaying = false;
                emit('playstate', false);
            }
        }
    }

    // PLAY
    async function play() {

        if (!state.queue.length) return;

        if (state.currentIndex === -1) {
            return playTrack(0);
        }

        try {
            await audio.play();
        } catch (error) {
            console.warn('Playback failed:', error);
        }
    }

    // PAUSE
    function pause() {
        audio.pause();
    }

    // TOGGLE
    function toggle() {
        if (audio.paused) {
            play();
        } else {
            pause();
        }
    }

    // NEXT
    function next() {

        if (!state.queue.length) return;

        let nextIndex;

        if (state.shuffle && state.queue.length > 1) {

            do {
                nextIndex = Math.floor(
                    Math.random() * state.queue.length
                );
            } while (nextIndex === state.currentIndex);

        } else {

            nextIndex = state.currentIndex + 1;

            if (nextIndex >= state.queue.length) {

                if (state.repeat === 'all') {
                    nextIndex = 0;
                } else {
                    pause();
                    audio.currentTime = 0;
                    emit('progress', {
                        currentTime: 0,
                        duration: audio.duration
                    });
                    return;
                }
            }
        }

        playTrack(nextIndex);
    }

    // PREVIOUS
    function previous() {

        if (!state.queue.length) return;

        if (audio.currentTime > 3) {
            audio.currentTime = 0;
            return;
        }

        const previousIndex =
            state.currentIndex > 0
                ? state.currentIndex - 1
                : state.queue.length - 1;

        playTrack(previousIndex);
    }

    // SHUFFLE
    function toggleShuffle() {
        state.shuffle = !state.shuffle;
        emit('shuffle', state.shuffle);
        return state.shuffle;
    }

    // REPEAT
    function cycleRepeat() {

        const modes = ['off', 'all', 'one'];

        const index = modes.indexOf(state.repeat);

        state.repeat = modes[(index + 1) % modes.length];

        emit('repeat', state.repeat);

        return state.repeat;
    }

    // SEEK
    function seek(value) {

        if (!Number.isFinite(audio.duration)) return;

        const percent = Math.max(0, Math.min(100, value));

        audio.currentTime =
            (percent / 100) * audio.duration;
    }

    // VOLUME
    function setVolume(value) {

        audio.volume = Math.max(0, Math.min(1, value));

        if (audio.volume > 0) {
            state.previousVolume = audio.volume;
        }

        emit('volume', audio.volume);
    }

    function toggleMute() {

        if (audio.volume > 0) {
            state.previousVolume = audio.volume;
            audio.volume = 0;
        } else {
            audio.volume = state.previousVolume;
        }

        emit('volume', audio.volume);
    }

    // REMOVE TRACK
    function removeTrack(index) {

        if (index < 0 || index >= state.queue.length) return;

        const wasCurrent = index === state.currentIndex;
        const track = state.queue[index];

        if (wasCurrent) {
            audio.pause();
            audio.removeAttribute('src');
            audio.load();
            state.isPlaying = false;
            state.currentIndex = -1;
        }

        URL.revokeObjectURL(track.url);

        state.queue.splice(index, 1);

        if (index < state.currentIndex) {
            state.currentIndex--;
        }

        emit('queuechange', state.queue);

        if (wasCurrent && state.queue.length) {

            const nextIndex = Math.min(
                index,
                state.queue.length - 1
            );

            playTrack(nextIndex);

        } else if (wasCurrent) {
            emit('trackchange', null);
            emit('playstate', false);
        }
    }

    // CLEAR QUEUE
    function clearQueue() {

        audio.pause();
        audio.removeAttribute('src');
        audio.load();

        state.queue.forEach(track => {
            URL.revokeObjectURL(track.url);
        });

        state.queue = [];
        state.currentIndex = -1;
        state.isPlaying = false;

        emit('queuechange', []);
        emit('trackchange', null);
        emit('playstate', false);
        emit('progress', {
            currentTime: 0,
            duration: 0
        });
    }

    // AUDIO EVENTS
    audio.addEventListener('play', () => {
        state.isPlaying = true;
        emit('playstate', true);
    });

    audio.addEventListener('pause', () => {
        state.isPlaying = false;
        emit('playstate', false);
    });

    audio.addEventListener('timeupdate', () => {

        emit('progress', {
            currentTime: audio.currentTime,
            duration: audio.duration
        });

    });

    audio.addEventListener('ended', () => {

        if (state.repeat === 'one') {
            audio.currentTime = 0;
            play();
        } else {
            next();
        }

    });

    audio.addEventListener('loadedmetadata', () => {
        emit('duration', audio.duration);
    });

    audio.addEventListener('error', () => {
        if (audio.currentSrc) {
            console.error('Audio playback error:', audio.error);
            emit('audioerror', audio.error);
        }
    });

    return {
        addTracks,
        playTrack,
        play,
        pause,
        toggle,
        next,
        previous,
        toggleShuffle,
        cycleRepeat,
        seek,
        setVolume,
        toggleMute,
        removeTrack,
        clearQueue,
        currentTrack,
        formatTime,
        on,

        getState: () => state,
        getAudio: () => audio
    };

})();
