
/**
 * FEIRA PLAYER
 * Application Integration Engine
 */

(() => {

    'use strict';

    // DOM ELEMENTS
    const $ = id => document.getElementById(id);

    const elements = {
        audio: $('audio'),
        musicFiles: $('musicFiles'),
        addMusic: $('addMusic'),

        cover: $('cover'),
        title: $('trackTitle'),
        artist: $('trackArtist'),

        queue: $('queue'),
        trackCount: $('trackCount'),
        dropZone: $('dropZone'),
        clearQueue: $('clearQueue'),

        playPause: $('playPause'),
        previous: $('previous'),
        next: $('next'),
        shuffle: $('shuffle'),
        repeat: $('repeat'),

        progress: $('progress'),
        currentTime: $('currentTime'),
        duration: $('duration'),
        volume: $('volume')
    };

    const DEFAULT_COVER =
        'assets/default-cover.jpg';

    let visualizerReady = false;
    let isSeeking = false;

    // SAFE TEXT
    function createText(tag, value, className = '') {

        const element = document.createElement(tag);

        element.textContent = value || '';

        if (className) {
            element.className = className;
        }

        return element;
    }

    // INITIALIZE VISUALIZER
    function initVisualizer() {

        if (!visualizerReady) {

            FeiraVisualizer.init(
                FeiraPlayer.getAudio()
            );

            visualizerReady = true;
        }

        FeiraVisualizer.resume().catch(console.warn);
    }

    // TRACK IMPORT
    async function importFiles(files) {

        const audioFiles = Array.from(files).filter(file =>
            file.type.startsWith('audio/') ||
            /\.(mp3|wav|ogg|m4a|flac|aac|opus)$/i.test(file.name)
        );

        if (!audioFiles.length) return;

        const imported = [];

        for (const file of audioFiles) {

            try {

                const metadata =
                    await FeiraMetadata.read(file);

console.log('METADATA:', file.name, metadata);
console.log('ARTWORK:', metadata.artwork);

                const coverURL = metadata.artwork
                    ? URL.createObjectURL(metadata.artwork.blob)
                    : DEFAULT_COVER;

                imported.push({

                    id: crypto.randomUUID(),

                    file,
                    url: URL.createObjectURL(file),

                    title: metadata.title,
                    artist: metadata.artist,
                    album: metadata.album,
                    year: metadata.year,

                    artwork: metadata.artwork,
                    coverURL,

                    duration: 0

                });

            } catch (error) {

                console.error(
                    'Failed to import:',
                    file.name,
                    error
                );

            }
        }

        if (imported.length) {
            FeiraPlayer.addTracks(imported);
        }

        elements.musicFiles.value = '';
    }

    // RENDER QUEUE
    function renderQueue(tracks) {

        elements.queue.replaceChildren();

        elements.trackCount.textContent =
            `${tracks.length} track${tracks.length !== 1 ? 's' : ''}`;

        if (!tracks.length) {

            const empty = createText(
                'p',
                'Your playlist is empty.',
                'queue-empty'
            );

            elements.queue.appendChild(empty);

            return;
        }

        const current = FeiraPlayer.getState().currentIndex;

        tracks.forEach((track, index) => {

            const item = document.createElement('div');

            item.className = 'queue-item';

            if (index === current) {
                item.classList.add('active');
            }

            item.addEventListener('click', () => {

                initVisualizer();

                FeiraPlayer.playTrack(index);

            });

            const image = document.createElement('img');

            image.src = track.coverURL || DEFAULT_COVER;
            image.alt = track.album || 'Album artwork';

            image.onerror = () => {
                image.src = DEFAULT_COVER;
            };

            const details = document.createElement('div');

            details.className = 'queue-details';

            details.append(
                createText('h4', track.title),
                createText('p', track.artist)
            );

            const duration = createText(
                'span',
                FeiraPlayer.formatTime(track.duration),
                'queue-duration'
            );

            const remove = createText(
                'button',
                '×',
                'queue-remove'
            );

            remove.type = 'button';
            remove.title = 'Remove track';

            remove.addEventListener('click', event => {

                event.stopPropagation();

                FeiraPlayer.removeTrack(index);

                if (track.coverURL !== DEFAULT_COVER) {
                    URL.revokeObjectURL(track.coverURL);
                }

            });

            item.append(
                image,
                details,
                duration,
                remove
            );

            elements.queue.appendChild(item);

        });
    }

    // UPDATE CURRENT TRACK
    function updateTrack(track) {

        if (!track) {

            elements.title.textContent = 'No Track Selected';
            elements.artist.textContent = 'Unknown Artist';

            elements.cover.src = DEFAULT_COVER;

            updatePlayButton(false);

            return;
        }

        elements.title.textContent = track.title;
        elements.artist.textContent = track.artist;

        elements.cover.src =
            track.coverURL || DEFAULT_COVER;

        elements.cover.onerror = () => {
            elements.cover.src = DEFAULT_COVER;
        };

        elements.currentTime.textContent = '00:00';

        elements.progress.value = 0;

        elements.duration.textContent =
            FeiraPlayer.formatTime(track.duration);

        renderQueue(FeiraPlayer.getState().queue);
    }

    // PLAY BUTTON
    function updatePlayButton(isPlaying) {

        elements.playPause.textContent =
            isPlaying ? 'Ⅱ' : '▶';

        elements.playPause.setAttribute(
            'aria-label',
            isPlaying ? 'Pause' : 'Play'
        );
    }

    // PROGRESS
    function updateProgress(data) {

        if (!data) return;

        const current = data.currentTime || 0;
        const duration = data.duration || 0;

        elements.currentTime.textContent =
            FeiraPlayer.formatTime(current);

        elements.duration.textContent =
            FeiraPlayer.formatTime(duration);

        if (!isSeeking) {

            elements.progress.value =
                duration > 0
                    ? (current / duration) * 100
                    : 0;
        }

        const track = FeiraPlayer.currentTrack();

        if (track && duration > 0) {
            track.duration = duration;
        }
    }

    // PLAYBACK CONTROLS
    elements.playPause.addEventListener('click', () => {

        initVisualizer();

        FeiraPlayer.toggle();

    });

    elements.previous.addEventListener('click', () => {

        initVisualizer();

        FeiraPlayer.previous();

    });

    elements.next.addEventListener('click', () => {

        initVisualizer();

        FeiraPlayer.next();

    });

    // SHUFFLE
    elements.shuffle.addEventListener('click', () => {

        const active = FeiraPlayer.toggleShuffle();

        elements.shuffle.classList.toggle('active', active);

    });

    // REPEAT
    elements.repeat.addEventListener('click', () => {

        const mode = FeiraPlayer.cycleRepeat();

        elements.repeat.classList.toggle(
            'active',
            mode !== 'off'
        );

        elements.repeat.textContent =
            mode === 'one' ? '↻¹' : '↻';

        elements.repeat.title =
            `Repeat: ${mode}`;
    });

    // PROGRESS SEEK
    elements.progress.addEventListener('pointerdown', () => {
        isSeeking = true;
    });

    elements.progress.addEventListener('input', () => {

        const audio = FeiraPlayer.getAudio();

        if (Number.isFinite(audio.duration)) {

            const time =
                (elements.progress.value / 100) *
                audio.duration;

            elements.currentTime.textContent =
                FeiraPlayer.formatTime(time);
        }

    });

    function finishSeek() {

        if (!isSeeking) return;

        FeiraPlayer.seek(elements.progress.value);

        isSeeking = false;
    }

    elements.progress.addEventListener('change', finishSeek);

    elements.progress.addEventListener(
        'pointerup',
        finishSeek
    );

    // VOLUME
    elements.volume.addEventListener('input', event => {

        FeiraPlayer.setVolume(
            Number(event.target.value)
        );

    });

    // ADD MUSIC
    elements.addMusic.addEventListener('click', () => {
        elements.musicFiles.click();
    });

    elements.musicFiles.addEventListener('change', event => {
        importFiles(event.target.files);
    });

    // CLEAR QUEUE
    elements.clearQueue.addEventListener('click', () => {

        const tracks = [
            ...FeiraPlayer.getState().queue
        ];

        FeiraPlayer.clearQueue();

        tracks.forEach(track => {

            if (track.coverURL !== DEFAULT_COVER) {
                URL.revokeObjectURL(track.coverURL);
            }

        });

    });

    // DRAG & DROP
    ['dragenter', 'dragover'].forEach(eventName => {

        elements.dropZone.addEventListener(eventName, event => {

            event.preventDefault();

            elements.dropZone.classList.add('drag-over');

        });

    });

    ['dragleave', 'drop'].forEach(eventName => {

        elements.dropZone.addEventListener(eventName, event => {

            event.preventDefault();

            elements.dropZone.classList.remove('drag-over');

        });

    });

    elements.dropZone.addEventListener('drop', event => {

        importFiles(event.dataTransfer.files);

    });

    // VISUALIZER MODE
    document.querySelectorAll('[data-mode]').forEach(button => {

        button.addEventListener('click', () => {

            const mode = button.dataset.mode;

            FeiraVisualizer.setMode(mode);

            document.querySelectorAll('[data-mode]').forEach(item => {
                item.classList.toggle('active', item === button);
            });

        });

    });

    // PLAYER EVENTS
    FeiraPlayer.on('queuechange', renderQueue);

    FeiraPlayer.on('trackchange', updateTrack);

    FeiraPlayer.on('playstate', updatePlayButton);

    FeiraPlayer.on('progress', updateProgress);

    FeiraPlayer.on('duration', duration => {

        const track = FeiraPlayer.currentTrack();

        if (track) {
            track.duration = duration;
            renderQueue(FeiraPlayer.getState().queue);
        }

    });

    FeiraPlayer.on('audioerror', error => {

        console.error('Audio error:', error);

    });

    // INITIAL UI
    elements.audio.volume = 0.8;

    renderQueue([]);

    console.log('Feira Player initialized.');

})();
