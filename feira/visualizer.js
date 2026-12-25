
/**
 * FEIRA PLAYER
 * Audio Visualizer Engine
 * Native Web Audio API + Canvas
 */

const FeiraVisualizer = (() => {

    const canvas = document.getElementById('visualizer');
    const ctx = canvas.getContext('2d');

    let audioContext = null;
    let analyser = null;
    let source = null;

    let frequencyData = null;
    let waveformData = null;

    let animationId = null;
    let mode = 'spectrum';

    let isInitialized = false;

    const config = {
        fftSize: 2048,
        smoothing: 0.82,
        barCount: 48,
        gap: 4
    };

    // INITIALIZE AUDIO ENGINE
    function init(audio) {

        if (isInitialized) return;

        const AudioContextClass =
            window.AudioContext ||
            window.webkitAudioContext;

        if (!AudioContextClass) {
            console.warn('Web Audio API not supported.');
            return;
        }

        audioContext = new AudioContextClass();

        analyser = audioContext.createAnalyser();

        analyser.fftSize = config.fftSize;
        analyser.smoothingTimeConstant = config.smoothing;

        source = audioContext.createMediaElementSource(audio);

        source.connect(analyser);
        analyser.connect(audioContext.destination);

        frequencyData = new Uint8Array(
            analyser.frequencyBinCount
        );

        waveformData = new Uint8Array(
            analyser.fftSize
        );

        isInitialized = true;

        resize();
        animate();
    }

    // RESUME AUDIO CONTEXT
    async function resume() {

        if (!audioContext) return;

        if (audioContext.state === 'suspended') {
            await audioContext.resume();
        }
    }

    // CANVAS RESIZE
    function resize() {

        const rect = canvas.getBoundingClientRect();

        if (!rect.width || !rect.height) return;

        const dpr = Math.min(
            window.devicePixelRatio || 1,
            2
        );

        canvas.width = rect.width * dpr;
        canvas.height = rect.height * dpr;

        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    window.addEventListener('resize', resize);

    // BACKGROUND
    function drawBackground(width, height) {

        ctx.clearRect(0, 0, width, height);

        const gradient = ctx.createLinearGradient(
            0, 0, width, height
        );

        gradient.addColorStop(0, '#b995ff');
        gradient.addColorStop(1, '#7048c8');

        return gradient;
    }

    // SPECTRUM
    function drawSpectrum(width, height) {

        analyser.getByteFrequencyData(frequencyData);

        const gradient = drawBackground(width, height);

        const count = config.barCount;
        const gap = config.gap;

        const barWidth = Math.max(
            1,
            (width - gap * (count - 1)) / count
        );

        const step = Math.max(
            1,
            Math.floor(frequencyData.length / count)
        );

        for (let i = 0; i < count; i++) {

            const index = i * step;

            const value = frequencyData[index] / 255;

            const barHeight = Math.max(
                2,
                value * height * 0.9
            );

            const x = i * (barWidth + gap);
            const y = (height - barHeight) / 2;

            ctx.fillStyle = gradient;

            ctx.shadowColor = 'rgba(185,149,255,.4)';
            ctx.shadowBlur = 8;

            ctx.beginPath();

            ctx.roundRect(
                x,
                y,
                barWidth,
                barHeight,
                barWidth / 2
            );

            ctx.fill();
        }

        ctx.shadowBlur = 0;
    }

    // WAVEFORM
    function drawWaveform(width, height) {

        analyser.getByteTimeDomainData(waveformData);

        drawBackground(width, height);

        ctx.beginPath();

        ctx.lineWidth = 2.5;
        ctx.strokeStyle = '#c9aaff';

        ctx.shadowColor = '#a77cff';
        ctx.shadowBlur = 12;

        const sliceWidth =
            width / waveformData.length;

        let x = 0;

        for (let i = 0; i < waveformData.length; i++) {

            const value = waveformData[i] / 128;
            const y = (value * height) / 2;

            if (i === 0) {
                ctx.moveTo(x, y);
            } else {
                ctx.lineTo(x, y);
            }

            x += sliceWidth;
        }

        ctx.lineTo(width, height / 2);
        ctx.stroke();

        ctx.shadowBlur = 0;
    }

    // ANIMATION LOOP
    function animate() {

        animationId = requestAnimationFrame(animate);

        if (!isInitialized) return;

        const rect = canvas.getBoundingClientRect();

        if (!rect.width || !rect.height) return;

        const width = rect.width;
        const height = rect.height;

        if (mode === 'spectrum') {
            drawSpectrum(width, height);
        } else {
            drawWaveform(width, height);
        }
    }

    // CHANGE MODE
    function setMode(newMode) {

        if (
            newMode !== 'spectrum' &&
            newMode !== 'waveform'
        ) return;

        mode = newMode;
    }

    // DESTROY
    function destroy() {

        if (animationId) {
            cancelAnimationFrame(animationId);
        }

        if (audioContext) {
            audioContext.close();
        }

        isInitialized = false;
        audioContext = null;
        analyser = null;
        source = null;
    }

    return {
        init,
        resume,
        setMode,
        destroy
    };

})();
