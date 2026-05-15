import React from 'react';
import { PlayingCard } from '../ui/components.jsx';

export default function Card({ card, size = 'md', faceDown = false, muted = false }) {
    return <PlayingCard card={card} size={size} faceDown={faceDown} muted={muted} />;
}
