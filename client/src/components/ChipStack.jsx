import React from 'react';
import { ChipAmount } from '../ui/components.jsx';

export default function ChipStack({ amount = 0, large = false }) {
    return <ChipAmount amount={amount} large={large} />;
}
