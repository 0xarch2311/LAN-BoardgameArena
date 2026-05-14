/**
 * QRCodeDisplay.jsx — Renders a QR code for a given URL.
 *
 * Uses the `qrcode` npm package to generate a base64 PNG data URL,
 * then renders it as an <img>. This avoids any canvas/SVG complexity.
 *
 * Props:
 *   url  — the URL to encode
 *   size — pixel size of the QR code image (default 180)
 */

import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';

export default function QRCodeDisplay({ url, size = 180 }) {
    const [dataUrl, setDataUrl] = useState(null);

    useEffect(() => {
        if (!url) return;
        QRCode.toDataURL(url, {
            width: size,
            margin: 2,
            color: { dark: '#1a1a2e', light: '#ffffff' },
        })
            .then(setDataUrl)
            .catch(console.error);
    }, [url, size]);

    if (!dataUrl) {
        return (
            <div style={{ width: size, height: size, background: '#111', borderRadius: 8 }} />
        );
    }

    return (
        <img
            src={dataUrl}
            alt={`QR code for ${url}`}
            width={size}
            height={size}
            style={{ borderRadius: 8, display: 'block' }}
        />
    );
}
