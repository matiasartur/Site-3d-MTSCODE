/* =========================================================
   MTSCODE — animações e interações
   ========================================================= */

const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;

// Posição do mouse compartilhada entre os efeitos
const mouse = { x: window.innerWidth / 2, y: window.innerHeight / 2, active: false };

window.addEventListener('pointermove', e => {
    mouse.x = e.clientX;
    mouse.y = e.clientY;
    mouse.active = true;
}, { passive: true });

document.documentElement.addEventListener('pointerleave', () => { mouse.active = false; });

const lerp = (a, b, t) => a + (b - a) * t;

/* ---------- AOS (animações ao aparecer) ---------- */
if (window.AOS) {
    AOS.init({ duration: 900, easing: 'ease-out-cubic', once: true, offset: 0, disable: reduceMotion });
}

/* ---------- Menu mobile ---------- */
(function menu() {
    const toggle = document.getElementById('menu-toggle');
    const nav = document.getElementById('nav');
    if (!toggle || !nav) return;

    function setMenu(open) {
        toggle.setAttribute('aria-expanded', open);
        toggle.setAttribute('aria-label', open ? 'Fechar menu' : 'Abrir menu');
        document.body.classList.toggle('menu-open', open);
    }

    toggle.addEventListener('click', () => setMenu(!document.body.classList.contains('menu-open')));
    nav.querySelectorAll('a').forEach(link => link.addEventListener('click', () => setMenu(false)));
    document.addEventListener('keydown', e => { if (e.key === 'Escape') setMenu(false); });
    window.matchMedia('(min-width: 901px)').addEventListener('change', e => { if (e.matches) setMenu(false); });
})();

/* ---------- Header muda ao rolar + barra de progresso ---------- */
(function scrollEffects() {
    const header = document.querySelector('.header');
    const progress = document.getElementById('scroll-progress');

    function update() {
        const y = window.scrollY;
        header?.classList.toggle('scrolled', y > 10);

        if (progress) {
            const max = document.documentElement.scrollHeight - window.innerHeight;
            progress.style.transform = `scaleX(${max > 0 ? y / max : 0})`;
        }
    }

    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    update();
})();

/* ---------- Título "embaralhado" (efeito hacker) ---------- */
(function scrambleTitle() {
    const el = document.querySelector('[data-scramble]');
    if (!el || reduceMotion) return;

    const finalText = el.textContent.trim();
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#$%&@<>/*+';
    const duration = 1400;
    const startDelay = 500;

    // Mantém a largura final enquanto embaralha, para o layout não "pular"
    el.style.display = 'inline-block';
    el.style.minWidth = `${el.getBoundingClientRect().width}px`;

    function run() {
        const start = performance.now();

        function frame(now) {
            const progress = Math.min((now - start) / duration, 1);
            const revealed = Math.floor(progress * finalText.length);
            let out = finalText.slice(0, revealed);

            for (let i = revealed; i < finalText.length; i++) {
                out += chars[Math.floor(Math.random() * chars.length)];
            }

            el.textContent = out;

            if (progress < 1) requestAnimationFrame(frame);
            else {
                el.textContent = finalText;
                el.style.minWidth = '';
            }
        }

        requestAnimationFrame(frame);
    }

    setTimeout(run, startDelay);

    // Embaralha de novo ao passar o mouse
    let busy = false;
    el.addEventListener('mouseenter', () => {
        if (busy) return;
        busy = true;
        el.style.minWidth = `${el.getBoundingClientRect().width}px`;
        run();
        setTimeout(() => { busy = false; }, duration);
    });
})();

/* ---------- Contadores dos números ---------- */
(function counters() {
    const items = document.querySelectorAll('[data-count]');
    if (!items.length) return;

    const format = (value, decimals) =>
        value.toLocaleString('pt-BR', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });

    function animate(el) {
        const target = parseFloat(el.dataset.count);
        const decimals = parseInt(el.dataset.decimals || '0', 10);
        const prefix = el.dataset.prefix || '';
        const suffix = el.dataset.suffix || '';
        const duration = 1800;
        const start = performance.now();

        function frame(now) {
            const t = Math.min((now - start) / duration, 1);
            const eased = 1 - Math.pow(1 - t, 4); // easeOutQuart
            el.textContent = prefix + format(target * eased, decimals) + suffix;
            if (t < 1) requestAnimationFrame(frame);
        }

        requestAnimationFrame(frame);
    }

    if (reduceMotion || !('IntersectionObserver' in window)) return; // mantém o valor final do HTML

    const observer = new IntersectionObserver(entries => {
        entries.forEach(entry => {
            if (!entry.isIntersecting) return;
            // pequeno atraso para combinar com a entrada do AOS
            setTimeout(() => animate(entry.target), 500);
            observer.unobserve(entry.target);
        });
    }, { threshold: 0.6 });

    items.forEach(el => {
        el.textContent = (el.dataset.prefix || '') + '0' + (el.dataset.suffix || '');
        observer.observe(el);
    });
})();

/* ---------- Botões: efeito de onda ao clicar ---------- */
(function ripple() {
    document.querySelectorAll('.btn').forEach(btn => {
        btn.addEventListener('pointerdown', e => {
            if (reduceMotion) return;
            const rect = btn.getBoundingClientRect();
            const size = Math.max(rect.width, rect.height) * 2;
            const wave = document.createElement('span');
            wave.className = 'ripple';
            wave.style.width = wave.style.height = `${size}px`;
            wave.style.left = `${e.clientX - rect.left - size / 2}px`;
            wave.style.top = `${e.clientY - rect.top - size / 2}px`;
            btn.appendChild(wave);
            wave.addEventListener('animationend', () => wave.remove());
        });
    });
})();

/* ---------- Botões magnéticos (só desktop) ---------- */
(function magnetic() {
    if (!finePointer || reduceMotion) return;

    // Física de mola: o botão "persegue" o alvo com aceleração e amortecimento,
    // então tanto o movimento quanto a volta ao lugar ficam contínuos e suaves.
    const STIFFNESS = 0.12; // força da mola (maior = mais rápido)
    const DAMPING = 0.72;   // amortecimento (menor = mais balanço)
    const MAX_OFFSET = 6;   // deslocamento máximo em px
    const clamp = (v, max) => Math.max(-max, Math.min(max, v));

    document.querySelectorAll('.btn, .menu-toggle').forEach(el => {
        const strength = 0.1;
        const s = { x: 0, y: 0, vx: 0, vy: 0, tx: 0, ty: 0, running: false };

        function step() {
            s.vx = (s.vx + (s.tx - s.x) * STIFFNESS) * DAMPING;
            s.vy = (s.vy + (s.ty - s.y) * STIFFNESS) * DAMPING;
            s.x += s.vx;
            s.y += s.vy;

            const settled =
                Math.abs(s.tx - s.x) < 0.05 && Math.abs(s.ty - s.y) < 0.05 &&
                Math.abs(s.vx) < 0.05 && Math.abs(s.vy) < 0.05;

            if (settled) {
                s.x = s.tx;
                s.y = s.ty;
                s.vx = s.vy = 0;
                s.running = false;
            }

            el.style.translate = s.x === 0 && s.y === 0 ? '' : `${s.x.toFixed(2)}px ${s.y.toFixed(2)}px`;
            if (s.running) requestAnimationFrame(step);
        }

        function start() {
            if (!s.running) {
                s.running = true;
                requestAnimationFrame(step);
            }
        }

        el.addEventListener('pointermove', e => {
            // desconta o deslocamento atual para medir a posição "original" do botão
            const rect = el.getBoundingClientRect();
            const cx = rect.left - s.x + rect.width / 2;
            const cy = rect.top - s.y + rect.height / 2;
            s.tx = clamp((e.clientX - cx) * strength, MAX_OFFSET);
            s.ty = clamp((e.clientY - cy) * strength, MAX_OFFSET);
            start();
        });

        el.addEventListener('pointerleave', () => {
            s.tx = 0;
            s.ty = 0;
            start();
        });
    });
})();

/* ---------- Parallax do fundo ---------- */
(function parallax() {
    if (reduceMotion) return;

    const gradient = document.querySelector('.bg-gradient');
    const blur = document.querySelector('.bg-blur');
    const par = { x: 0, y: 0 };

    function frame() {
        // parallax: -1 a 1 conforme a posição do mouse
        const targetX = finePointer ? (mouse.x / window.innerWidth - 0.5) * 2 : 0;
        const targetY = finePointer ? (mouse.y / window.innerHeight - 0.5) * 2 : 0;
        par.x = lerp(par.x, targetX, 0.05);
        par.y = lerp(par.y, targetY, 0.05);
        const scroll = window.scrollY;

        if (gradient) gradient.style.transform = `translate(${par.x * -30}px, ${par.y * -20 + scroll * 0.2}px)`;
        if (blur) blur.style.transform = `translate(${par.x * 40}px, ${par.y * 30}px)`;

        requestAnimationFrame(frame);
    }

    requestAnimationFrame(frame);
})();

/* ---------- Robô 3D: some o spinner e aparece com fade ---------- */
(function robotReveal() {
    const robot = document.querySelector('.robot-3d');
    if (!robot) return;
    robot.addEventListener('load-complete', () => robot.classList.add('loaded'));
    // garantia caso o evento não dispare
    setTimeout(() => robot.classList.add('loaded'), 6000);
})();
