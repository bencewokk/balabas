// Single entry for the client JS. The paint is code-split (see look.ts).
import './reveal';
import { initCopyEmail } from './copy-email';
import { initLook } from './look';
import { initNav } from './nav';
import { initTabs } from './tabs';

initNav();
initLook();
initCopyEmail();
initTabs();
