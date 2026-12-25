
/**
 * FEIRA PLAYER
 * Metadata Engine - ID3v2
 * Native JavaScript
 */

const FeiraMetadata = (() => {

    const decoder = new TextDecoder();

    // Read synchsafe integer (ID3v2)
    function readSynchsafe(view, offset) {
        return (
            (view.getUint8(offset) & 0x7f) * 2097152 +
            (view.getUint8(offset + 1) & 0x7f) * 16384 +
            (view.getUint8(offset + 2) & 0x7f) * 128 +
            (view.getUint8(offset + 3) & 0x7f)
        );
    }

    // Read normal integer
    function readUint32(view, offset) {
        return view.getUint32(offset, false);
    }

    // Decode ID3 text
    function decodeText(data) {
        if (!data || !data.length) return '';

        const encoding = data[0];
        const content = data.subarray(1);

        try {
            switch (encoding) {

                case 0:
                    return decoder.decode(content).replace(/\0/g, '').trim();

                case 1:
                    return new TextDecoder('utf-16').decode(content)
                        .replace(/\0/g, '').trim();

                case 2:
                    return new TextDecoder('utf-16be').decode(content)
                        .replace(/\0/g, '').trim();

                case 3:
                    return new TextDecoder('utf-8').decode(content)
                        .replace(/\0/g, '').trim();

                default:
                    return '';
            }

        } catch {
            return '';
        }
    }

    // Parse APIC artwork
    function parseAPIC(data) {

        if (data.length < 5) return null;

        const encoding = data[0];

        let offset = 1;
        let mimeEnd = offset;

        while (mimeEnd < data.length && data[mimeEnd] !== 0) {
            mimeEnd++;
        }

        if (mimeEnd >= data.length) return null;

        const mime = decoder.decode(
            data.subarray(offset, mimeEnd)
        );

        offset = mimeEnd + 1;

        // Picture type
        offset++;

        // Description terminator
        if (encoding === 0 || encoding === 3) {

            while (offset < data.length && data[offset] !== 0) {
                offset++;
            }

            offset += 1;

        } else if (encoding === 1 || encoding === 2) {

            while (
                offset + 1 < data.length &&
                !(data[offset] === 0 && data[offset + 1] === 0)
            ) {
                offset += 2;
            }

            offset += 2;
        }

        if (offset >= data.length) return null;

        const imageData = data.slice(offset);

        return {
            mime,
            blob: new Blob([imageData], {
                type: mime || 'image/jpeg'
            })
        };
    }

    // Parse ID3 frames
    function parseFrames(buffer, version, flags) {

        const view = new DataView(buffer);
        const bytes = new Uint8Array(buffer);

        let offset = 0;

        const result = {
            title: '',
            artist: '',
            album: '',
            year: '',
            artwork: null
        };

        // Extended header
        if (flags & 0x40) {

            if (version === 3) {
                const extSize = readUint32(view, offset);
                offset += 4 + extSize;

            } else if (version === 4) {
                const extSize = readSynchsafe(view, offset);
                offset += extSize;
            }
        }

        while (offset + 10 <= buffer.byteLength) {

            const frameID = decoder.decode(
                bytes.subarray(offset, offset + 4)
            );

            if (!/^[A-Z0-9]{4}$/.test(frameID)) break;

            let frameSize;

            if (version === 4) {
                frameSize = readSynchsafe(view, offset + 4);
            } else {
                frameSize = readUint32(view, offset + 4);
            }

            if (frameSize <= 0 ||
                offset + 10 + frameSize > buffer.byteLength) {
                break;
            }

            const frameFlags = view.getUint16(offset + 8, false);

            const frameData = bytes.subarray(
                offset + 10,
                offset + 10 + frameSize
            );

            offset += 10 + frameSize;

            // Skip compressed, encrypted or grouped frames
            if (frameFlags & 0x00C0) continue;

            // Handle v2.4 frame-level unsynchronisation
            if (version === 4 && (frameFlags & 0x0002)) {
                continue;
            }

            switch (frameID) {

                case 'TIT2':
                    result.title = decodeText(frameData);
                    break;

                case 'TPE1':
                    result.artist = decodeText(frameData);
                    break;

                case 'TALB':
                    result.album = decodeText(frameData);
                    break;

                case 'TYER':
                case 'TDRC':
                    result.year = decodeText(frameData);
                    break;

                case 'APIC':
                    if (!result.artwork) {
                        result.artwork = parseAPIC(frameData);
                    }
                    break;
            }
        }

        return result;
    }

    // Main reader
    async function read(file) {

        const fallback = {
            title: file.name.replace(/\.[^/.]+$/, ''),
            artist: 'Unknown Artist',
            album: 'Unknown Album',
            year: '',
            artwork: null
        };

        try {

            const header = await file.slice(0, 10).arrayBuffer();

            const bytes = new Uint8Array(header);

            console.log('ID3 DEBUG:', {
                file: file.name,
                size: file.size,
                header: Array.from(bytes),
                signature: String.fromCharCode(...bytes.slice(0, 3)),
                version: bytes[3],
                flags: bytes[5]
            });

            if (
                bytes.length < 10 ||
                String.fromCharCode(...bytes.subarray(0, 3)) !== 'ID3'
            ) {
                return fallback;
            }

            const version = bytes[3];
            const flags = bytes[5];

            if (version !== 2 && version !== 3 && version !== 4) {
                console.warn('Unsupported ID3 version:', version);
                return fallback;
            }

            const size = readSynchsafe(
                new DataView(header),
                6
            );
            
            const maxSize = 16 * 1024 * 1024;
            
            if (size <= 0 || size > maxSize) {
                console.warn('Invalid ID3 tag size:', size);
                return fallback;
            }
            
            const start = 10;
            const end = Math.min(file.size, start + size);
            
            const tagBuffer = await file.slice(start, end).arrayBuffer();

            const parsed = parseFrames(tagBuffer, version, flags);

            return {
                title: parsed.title || fallback.title,
                artist: parsed.artist || fallback.artist,
                album: parsed.album || fallback.album,
                year: parsed.year,
                artwork: parsed.artwork
            };

        } catch (error) {

            console.error('Metadata error:', error);

            return fallback;
        }
    }

    return { read };

})();
