import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// Clips draw their texts on a canvas, which only uses fonts that are already loaded.
for (const weight of [500, 600, 700]) void document.fonts.load(`${weight} 40px Gabarito`, 'Aą0');

createRoot(document.getElementById('root')!).render(<App />);
