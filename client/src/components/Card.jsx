/**
 * Card.jsx — Renders a single playing card.
 *
 * Props:
 *   card     — { suit, rank, id } object, or null for a blank/face-down card
 *   size     — 'sm' | 'md' | 'lg'
 *   faceDown — boolean, renders card back if true
 */

import React from 'react';

const RED_SUITS = ['♥', '♦'];

const SIZES = {
    sm: { width: 38, height: 54, fontSize: '0.7rem', cornerSize: '0.55rem' },
    md: { width: 56, height: 78, fontSize: '0.95rem', cornerSize: '0.75rem' },
    lg: { width: 72, height: 100, fontSize: '1.15rem', cornerSize: '0.9rem' },
};

export default function Card({ card, size = 'md', faceDown = false }) {
    const dim = SIZES[size] || SIZES.md;
    const isRed = card && RED_SUITS.includes(card.suit);

    const baseStyle = {
        width: dim.width,
        height: dim.height,
        borderRadius: '6px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        userSelect: 'none',
        flexShrink: 0,
        position: 'relative',
        fontWeight: 700,
        boxShadow: '0 2px 6px rgba(0,0,0,0.4)',
    };

    if (faceDown || !card) {
        return (
            <div style={{
                ...baseStyle,
                background: 'linear-gradient(135deg, #1a237e 0%, #283593 100%)',
                border: '1px solid #3949ab',
            }}>
                <span style={{ fontSize: dim.cornerSize, color: '#5c6bc0' }}>🂠</span>
            </div>
        );
    }

    return (
        <div style={{
            ...baseStyle,
            background: '#fff',
            border: '1px solid #ccc',
            color: isRed ? '#c0392b' : '#1a1a2e',
        }}>
            {/* Top-left corner */}
            <div style={{ position: 'absolute', top: 4, left: 5, lineHeight: 1 }}>
                <div style={{ fontSize: dim.cornerSize }}>{card.rank}</div>
                <div style={{ fontSize: dim.cornerSize }}>{card.suit}</div>
            </div>
            {/* Center suit */}
            <span style={{ fontSize: dim.fontSize }}>{card.suit}</span>
            {/* Bottom-right corner (rotated) */}
            <div style={{ position: 'absolute', bottom: 4, right: 5, lineHeight: 1, transform: 'rotate(180deg)' }}>
                <div style={{ fontSize: dim.cornerSize }}>{card.rank}</div>
                <div style={{ fontSize: dim.cornerSize }}>{card.suit}</div>
            </div>
        </div>
    );
}
