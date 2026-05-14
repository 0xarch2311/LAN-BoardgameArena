/**
 * ChipStack.jsx — Displays a chip count with a visual chip icon.
 *
 * Props:
 *   amount — number of chips
 *   large  — boolean, increases font size (used in PlayerView header)
 */

import React from 'react';

export default function ChipStack({ amount = 0, large = false }) {
    return (
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
            <span style={{ fontSize: large ? '1.3rem' : '1rem' }}>🪙</span>
            <span style={{
                color: '#e2b96f',
                fontWeight: 700,
                fontSize: large ? '1.3rem' : '0.95rem',
            }}>
                {amount.toLocaleString()}
            </span>
        </div>
    );
}
