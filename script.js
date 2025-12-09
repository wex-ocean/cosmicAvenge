        // ============================================
        // COSMIC AVENGER: ULTIMATE EDITION
        // ============================================

        const canvas = document.getElementById('gameCanvas');
        const ctx = canvas.getContext('2d');

        // --- Game Constants ---
        const GAME_STATES = {
            START: 'start',
            PLAYING: 'playing',
            PAUSED: 'paused',
            SHOP: 'shop',
            GAME_OVER: 'gameOver',
            BOSS_WARNING: 'bossWarning'
        };

        const ENEMY_TYPES = {
            ASTEROID: 'asteroid',
            UFO: 'ufo',
            HOMING_MINE: 'homingMine',
            BOMBER: 'bomber',
            BOSS: 'boss'
        };

        const WEAPON_TYPES = {
            SINGLE: { name: 'Single Shot', bullets: 1, spread: 0, color: '#ff0' },
            DOUBLE: { name: 'Double Shot', bullets: 2, spread: 15, color: '#0f0' },
            TRIPLE: { name: 'Triple Spread', bullets: 3, spread: 20, color: '#0ff' },
            LASER: { name: 'Laser Beam', bullets: 1, spread: 0, color: '#f0f', isLaser: true }
        };

        const POWERUP_TYPES = {
            SHIELD: { symbol: 'S', color: '#0af', name: 'Shield' },
            RAPID_FIRE: { symbol: 'R', color: '#f44', name: 'Rapid Fire' },
            WEAPON_UP: { symbol: 'W', color: '#f0f', name: 'Weapon Upgrade' },
            EXTRA_LIFE: { symbol: '♥', color: '#f00', name: 'Extra Life' },
            NUKE: { symbol: '☢', color: '#ff0', name: 'Nuke' },
            MAGNET: { symbol: 'M', color: '#af0', name: 'Magnet' },
            COIN: { symbol: '●', color: '#fd0', name: 'Coin' }
        };

        // --- Game State ---
        let gameState = GAME_STATES.START;
        let score = 0;
        let coins = 0;
        let lives = 3;
        let maxLives = 5;
        let wave = 1;
        let enemiesRemaining = 0;
        let bossActive = false;
        let comboCount = 0;
        let comboTimer = 0;
        let comboMultiplier = 1;
        let screenShake = 0;
        let highScore = parseInt(localStorage.getItem('cosmicAvengerUltimateHighScore')) || 0;
        let totalCoins = parseInt(localStorage.getItem('cosmicAvengerTotalCoins')) || 0;

        // Statistics
        let stats = {
            enemiesKilled: 0,
            shotsFired: 0,
            shotsHit: 0,
            powerUpsCollected: 0,
            bossesDefeated: 0,
            maxCombo: 0,
            timePlayed: 0
        };

        // Achievements
        let achievements = [];
        let achievementQueue = [];

        // --- Audio System ---
        const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        let musicOscillator = null;
        let musicGain = null;

        function playSound(freq, type, duration, volume = 0.15) {
            if (audioCtx.state === 'suspended') audioCtx.resume();
            const osc = audioCtx.createOscillator();
            const gain = audioCtx.createGain();
            osc.connect(gain);
            gain.connect(audioCtx.destination);
            osc.type = type;
            osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
            gain.gain.setValueAtTime(volume, audioCtx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
            osc.start(audioCtx.currentTime);
            osc.stop(audioCtx.currentTime + duration);
        }

        function playExplosionSound(size) {
            playSound(80 + Math.random() * 40, 'sawtooth', 0.3, 0.2);
            setTimeout(() => playSound(60, 'square', 0.2, 0.1), 50);
        }

        function playPowerUpSound() {
            playSound(523, 'sine', 0.1, 0.15);
            setTimeout(() => playSound(659, 'sine', 0.1, 0.15), 100);
            setTimeout(() => playSound(784, 'sine', 0.15, 0.15), 200);
        }

        function playBossWarningSound() {
            for (let i = 0; i < 3; i++) {
                setTimeout(() => playSound(200, 'square', 0.2, 0.2), i * 400);
            }
        }

        // --- Player ---
        const player = {
            x: canvas.width / 2 - 25,
            y: canvas.height - 80,
            width: 50,
            height: 35,
            speed: 6,
            dx: 0,
            dy: 0,
            isShielded: false,
            shieldTimer: 0,
            invincible: false,
            invincibleTimer: 0,
            rapidFire: false,
            rapidFireTimer: 0,
            hasMagnet: false,
            magnetTimer: 0,
            weaponLevel: 0,
            weapons: [WEAPON_TYPES.SINGLE, WEAPON_TYPES.DOUBLE, WEAPON_TYPES.TRIPLE, WEAPON_TYPES.LASER],
            bombs: 2,
            maxBombs: 5,
            dashCooldown: 0,
            isDashing: false,
            dashTimer: 0,
            thrusterFrame: 0
        };

        let fireRate = 200;
        let lastShotTime = 0;
        let isLaserActive = false;

        // --- Game Object Arrays ---
        let bullets = [];
        let enemyBullets = [];
        let enemies = [];
        let particles = [];
        let powerUps = [];
        let stars = [];
        let floatingTexts = [];
        let boss = null;

        // --- Initialize Stars ---
        function initStars() {
            stars = [];
            for (let i = 0; i < 150; i++) {
                stars.push({
                    x: Math.random() * canvas.width,
                    y: Math.random() * canvas.height,
                    radius: Math.random() * 2,
                    speed: Math.random() * 2 + 0.5,
                    brightness: Math.random()
                });
            }
        }
        initStars();

        // --- Utility Functions ---
        function lerp(a, b, t) {
            return a + (b - a) * t;
        }

        function distance(x1, y1, x2, y2) {
            return Math.hypot(x2 - x1, y2 - y1);
        }

        function randomRange(min, max) {
            return Math.random() * (max - min) + min;
        }

        function addFloatingText(text, x, y, color = '#fff', size = 20) {
            floatingTexts.push({
                text, x, y, color, size,
                vy: -2,
                alpha: 1,
                life: 60
            });
        }

        function addAchievement(title) {
            if (!achievements.includes(title)) {
                achievements.push(title);
                achievementQueue.push({ title, timer: 180 });
                playPowerUpSound();
            }
        }

        function triggerScreenShake(intensity) {
            screenShake = Math.max(screenShake, intensity);
        }

        // --- Drawing Functions ---
        function drawStarfield() {
            stars.forEach(star => {
                star.y += star.speed;
                if (star.y > canvas.height) {
                    star.y = 0;
                    star.x = Math.random() * canvas.width;
                }
                const flicker = 0.7 + Math.sin(Date.now() * 0.01 + star.x) * 0.3;
                ctx.fillStyle = `rgba(255, 255, 255, ${star.brightness * flicker})`;
                ctx.beginPath();
                ctx.arc(star.x, star.y, star.radius, 0, Math.PI * 2);
                ctx.fill();
            });
        }

        function drawPlayer() {
            ctx.save();
            const centerX = player.x + player.width / 2;
            const centerY = player.y + player.height / 2;

            // Thruster effect
            player.thrusterFrame += 0.3;
            const thrusterLength = 15 + Math.sin(player.thrusterFrame) * 8;
            const gradient = ctx.createLinearGradient(centerX, player.y + player.height, centerX, player.y + player.height + thrusterLength);
            gradient.addColorStop(0, '#0af');
            gradient.addColorStop(0.5, '#00f');
            gradient.addColorStop(1, 'transparent');
            ctx.fillStyle = gradient;
            ctx.beginPath();
            ctx.moveTo(player.x + 15, player.y + player.height);
            ctx.lineTo(centerX, player.y + player.height + thrusterLength);
            ctx.lineTo(player.x + player.width - 15, player.y + player.height);
            ctx.closePath();
            ctx.fill();

            // Ship body
            const shipGradient = ctx.createLinearGradient(player.x, player.y, player.x + player.width, player.y + player.height);
            shipGradient.addColorStop(0, '#4a9');
            shipGradient.addColorStop(0.5, '#0f0');
            shipGradient.addColorStop(1, '#4a9');
            
            ctx.fillStyle = shipGradient;
            ctx.beginPath();
            ctx.moveTo(centerX, player.y);
            ctx.lineTo(player.x + player.width, player.y + player.height);
            ctx.lineTo(player.x + player.width - 10, player.y + player.height - 5);
            ctx.lineTo(centerX, player.y + player.height - 10);
            ctx.lineTo(player.x + 10, player.y + player.height - 5);
            ctx.lineTo(player.x, player.y + player.height);
            ctx.closePath();
            ctx.fill();

            // Cockpit
            ctx.fillStyle = '#0ff';
            ctx.beginPath();
            ctx.ellipse(centerX, player.y + 15, 8, 12, 0, 0, Math.PI * 2);
            ctx.fill();

            // Shield effect
            if (player.isShielded) {
                ctx.strokeStyle = '#0ff';
                ctx.lineWidth = 3;
                ctx.shadowColor = '#0ff';
                ctx.shadowBlur = 20;
                ctx.beginPath();
                ctx.arc(centerX, centerY, 45, 0, Math.PI * 2);
                ctx.stroke();
                ctx.shadowBlur = 0;
            }

            // Invincibility flash
            if (player.invincible && Math.floor(Date.now() / 80) % 2 === 0) {
                ctx.strokeStyle = '#fff';
                ctx.lineWidth = 2;
                ctx.beginPath();
                ctx.arc(centerX, centerY, 40, 0, Math.PI * 2);
                ctx.stroke();
            }

            // Magnet effect
            if (player.hasMagnet) {
                ctx.strokeStyle = '#af0';
                ctx.lineWidth = 2;
                ctx.setLineDash([5, 5]);
                ctx.beginPath();
                ctx.arc(centerX, centerY, 100, 0, Math.PI * 2);
                ctx.stroke();
                ctx.setLineDash([]);
            }

            // Dash effect
            if (player.isDashing) {
                ctx.fillStyle = 'rgba(0, 255, 255, 0.3)';
                for (let i = 1; i <= 3; i++) {
                    ctx.beginPath();
                    ctx.moveTo(centerX, player.y + i * 10);
                    ctx.lineTo(player.x + player.width, player.y + player.height + i * 10);
                    ctx.lineTo(player.x, player.y + player.height + i * 10);
                    ctx.closePath();
                    ctx.fill();
                }
            }

            ctx.restore();
        }

        function drawBullets() {
            bullets.forEach(bullet => {
                if (bullet.isLaser) {
                    const gradient = ctx.createLinearGradient(bullet.x, bullet.y, bullet.x, bullet.y - bullet.height);
                    gradient.addColorStop(0, 'rgba(255, 0, 255, 0)');
                    gradient.addColorStop(0.5, '#f0f');
                    gradient.addColorStop(1, 'rgba(255, 0, 255, 0)');
                    ctx.fillStyle = gradient;
                    ctx.shadowColor = '#f0f';
                    ctx.shadowBlur = 10;
                    ctx.fillRect(bullet.x - bullet.width/2, bullet.y, bullet.width, bullet.height);
                    ctx.shadowBlur = 0;
                } else {
                    ctx.fillStyle = bullet.color || '#ff0';
                    ctx.shadowColor = bullet.color || '#ff0';
                    ctx.shadowBlur = 8;
                    ctx.fillRect(bullet.x, bullet.y, bullet.width, bullet.height);
                    ctx.shadowBlur = 0;

                    // Bullet trail
                    ctx.fillStyle = `rgba(255, 255, 0, 0.3)`;
                    ctx.fillRect(bullet.x, bullet.y + bullet.height, bullet.width, 10);
                }
            });
        }

        function drawEnemyBullets() {
            ctx.fillStyle = '#f55';
            enemyBullets.forEach(bullet => {
                ctx.beginPath();
                ctx.arc(bullet.x, bullet.y, bullet.radius, 0, Math.PI * 2);
                ctx.fill();
            });
        }

        function drawEnemies() {
            enemies.forEach(enemy => {
                ctx.save();
                
                switch(enemy.type) {
                    case ENEMY_TYPES.ASTEROID:
                        ctx.fillStyle = enemy.isGold ? '#fd0' : '#888';
                        ctx.strokeStyle = enemy.isGold ? '#fa0' : '#555';
                        ctx.lineWidth = 2;
                        ctx.beginPath();
                        ctx.moveTo(enemy.x + enemy.vertices[0].x, enemy.y + enemy.vertices[0].y);
                        for (let i = 1; i < enemy.vertices.length; i++) {
                            ctx.lineTo(enemy.x + enemy.vertices[i].x, enemy.y + enemy.vertices[i].y);
                        }
                        ctx.closePath();
                        ctx.fill();
                        ctx.stroke();
                        break;

                    case ENEMY_TYPES.UFO:
                        // UFO body
                        ctx.fillStyle = '#a0a';
                        ctx.beginPath();
                        ctx.ellipse(enemy.x, enemy.y, enemy.size, enemy.size / 2, 0, 0, Math.PI * 2);
                        ctx.fill();
                        // UFO dome
                        ctx.fillStyle = '#f0f';
                        ctx.beginPath();
                        ctx.ellipse(enemy.x, enemy.y - 5, enemy.size / 2, enemy.size / 2, 0, Math.PI, 0);
                        ctx.fill();
                        // UFO lights
                        ctx.fillStyle = Math.floor(Date.now() / 100) % 2 ? '#ff0' : '#f00';
                        for (let i = 0; i < 3; i++) {
                            const angle = (Date.now() / 500 + i * 2) % (Math.PI * 2);
                            ctx.beginPath();
                            ctx.arc(enemy.x + Math.cos(angle) * enemy.size * 0.7, enemy.y + Math.sin(angle) * enemy.size * 0.3, 3, 0, Math.PI * 2);
                            ctx.fill();
                        }
                        break;

                    case ENEMY_TYPES.HOMING_MINE:
                        ctx.fillStyle = '#f00';
                        ctx.strokeStyle = '#f55';
                        ctx.lineWidth = 2;
                        // Draw spiky mine
                        ctx.beginPath();
                        for (let i = 0; i < 8; i++) {
                            const angle = (i / 8) * Math.PI * 2 + Date.now() / 500;
                            const r = i % 2 === 0 ? enemy.size : enemy.size * 0.5;
                            const px = enemy.x + Math.cos(angle) * r;
                            const py = enemy.y + Math.sin(angle) * r;
                            if (i === 0) ctx.moveTo(px, py);
                            else ctx.lineTo(px, py);
                        }
                        ctx.closePath();
                        ctx.fill();
                        ctx.stroke();
                        // Blinking light
                        if (Math.floor(Date.now() / 200) % 2) {
                            ctx.fillStyle = '#fff';
                            ctx.beginPath();
                            ctx.arc(enemy.x, enemy.y, 5, 0, Math.PI * 2);
                            ctx.fill();
                        }
                        break;

                    case ENEMY_TYPES.BOMBER:
                        ctx.fillStyle = '#5a5';
                        ctx.beginPath();
                        ctx.moveTo(enemy.x, enemy.y - enemy.size);
                        ctx.lineTo(enemy.x + enemy.size, enemy.y + enemy.size);
                        ctx.lineTo(enemy.x - enemy.size, enemy.y + enemy.size);
                        ctx.closePath();
                        ctx.fill();
                        ctx.fillStyle = '#afa';
                        ctx.beginPath();
                        ctx.arc(enemy.x, enemy.y, enemy.size * 0.4, 0, Math.PI * 2);
                        ctx.fill();
                        break;
                }

                // Health bar for tough enemies
                if (enemy.maxHealth > 1) {
                    const barWidth = enemy.size * 2;
                    const barHeight = 4;
                    const barX = enemy.x - barWidth / 2;
                    const barY = enemy.y - enemy.size - 10;
                    ctx.fillStyle = '#300';
                    ctx.fillRect(barX, barY, barWidth, barHeight);
                    ctx.fillStyle = '#0f0';
                    ctx.fillRect(barX, barY, barWidth * (enemy.health / enemy.maxHealth), barHeight);
                }

                ctx.restore();
            });
        }

        function drawBoss() {
            if (!boss) return;

            ctx.save();
            
            // Boss body
            const gradient = ctx.createRadialGradient(boss.x, boss.y, 0, boss.x, boss.y, boss.size);
            gradient.addColorStop(0, '#f55');
            gradient.addColorStop(0.5, '#a00');
            gradient.addColorStop(1, '#500');
            ctx.fillStyle = gradient;
            
            ctx.beginPath();
            for (let i = 0; i < 12; i++) {
                const angle = (i / 12) * Math.PI * 2 + Date.now() / 1000;
                const r = i % 2 === 0 ? boss.size : boss.size * 0.7;
                const px = boss.x + Math.cos(angle) * r;
                const py = boss.y + Math.sin(angle) * r;
                if (i === 0) ctx.moveTo(px, py);
                else ctx.lineTo(px, py);
            }
            ctx.closePath();
            ctx.fill();

            // Boss eye
            ctx.fillStyle = '#ff0';
            ctx.beginPath();
            ctx.arc(boss.x, boss.y, boss.size * 0.3, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#000';
            ctx.beginPath();
            const eyeAngle = Math.atan2(player.y - boss.y, player.x - boss.x);
            ctx.arc(boss.x + Math.cos(eyeAngle) * 10, boss.y + Math.sin(eyeAngle) * 10, boss.size * 0.15, 0, Math.PI * 2);
            ctx.fill();

            // Boss health bar
            const barWidth = 400;
            const barHeight = 20;
            const barX = (canvas.width - barWidth) / 2;
            const barY = 50;
            ctx.fillStyle = '#300';
            ctx.fillRect(barX, barY, barWidth, barHeight);
            ctx.fillStyle = '#f00';
            ctx.fillRect(barX, barY, barWidth * (boss.health / boss.maxHealth), barHeight);
            ctx.strokeStyle = '#fff';
            ctx.lineWidth = 2;
            ctx.strokeRect(barX, barY, barWidth, barHeight);

            ctx.fillStyle = '#fff';
            ctx.font = '14px "Courier New"';
            ctx.textAlign = 'center';
            ctx.fillText(`BOSS - Wave ${wave}`, canvas.width / 2, barY - 5);

            ctx.restore();
        }

        function drawParticles() {
            for (let i = particles.length - 1; i >= 0; i--) {
                const p = particles[i];
                p.x += p.vx;
                p.y += p.vy;
                p.alpha -= 0.02;
                p.size *= 0.98;

                if (p.alpha <= 0 || p.size < 0.5) {
                    particles.splice(i, 1);
                    continue;
                }

                ctx.globalAlpha = p.alpha;
                ctx.fillStyle = p.color;
                if (p.type === 'spark') {
                    ctx.beginPath();
                    ctx.moveTo(p.x, p.y);
                    ctx.lineTo(p.x - p.vx * 3, p.y - p.vy * 3);
                    ctx.strokeStyle = p.color;
                    ctx.lineWidth = p.size;
                    ctx.stroke();
                } else {
                    ctx.fillRect(p.x - p.size/2, p.y - p.size/2, p.size, p.size);
                }
                ctx.globalAlpha = 1;
            }
        }

        function drawPowerUps() {
            powerUps.forEach(p => {
                // Glow effect
                ctx.shadowColor = p.color;
                ctx.shadowBlur = 15;
                
                // Pulsing circle background
                const pulse = 1 + Math.sin(Date.now() / 200) * 0.2;
                ctx.fillStyle = `${p.color}33`;
                ctx.beginPath();
                ctx.arc(p.x, p.y, 18 * pulse, 0, Math.PI * 2);
                ctx.fill();

                ctx.fillStyle = p.color;
                ctx.font = 'bold 22px "Courier New"';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillText(p.symbol, p.x, p.y);
                
                ctx.shadowBlur = 0;
            });
        }

        function drawFloatingTexts() {
            for (let i = floatingTexts.length - 1; i >= 0; i--) {
                const ft = floatingTexts[i];
                ft.y += ft.vy;
                ft.alpha -= 0.016;
                ft.life--;

                if (ft.life <= 0) {
                    floatingTexts.splice(i, 1);
                    continue;
                }

                ctx.globalAlpha = ft.alpha;
                ctx.fillStyle = ft.color;
                ctx.font = `bold ${ft.size}px "Courier New"`;
                ctx.textAlign = 'center';
                ctx.fillText(ft.text, ft.x, ft.y);
                ctx.globalAlpha = 1;
            }
        }

        function drawUI() {
            ctx.fillStyle = '#fff';
            ctx.font = '20px "Courier New"';
            ctx.textAlign = 'left';
            
            // Score and combo
            ctx.fillText(`Score: ${score}`, 10, 30);
            if (comboCount > 1) {
                ctx.fillStyle = '#ff0';
                ctx.fillText(`Combo: x${comboCount} (${comboMultiplier.toFixed(1)}x)`, 10, 55);
            }

            // Coins
            ctx.fillStyle = '#fd0';
            ctx.fillText(`● ${coins}`, 10, 80);

            // Wave
            ctx.fillStyle = '#0ff';
            ctx.textAlign = 'center';
            ctx.fillText(`Wave ${wave}`, canvas.width / 2, 30);
            if (!bossActive && enemiesRemaining > 0) {
                ctx.font = '14px "Courier New"';
                ctx.fillText(`Enemies: ${enemiesRemaining}`, canvas.width / 2, 50);
            }

            // Lives and bombs
            ctx.textAlign = 'right';
            ctx.fillStyle = '#f00';
            ctx.font = '20px "Courier New"';
            let livesText = '';
            for (let i = 0; i < lives; i++) livesText += '♥ ';
            ctx.fillText(livesText, canvas.width - 10, 30);

            ctx.fillStyle = '#ff0';
            let bombsText = '';
            for (let i = 0; i < player.bombs; i++) bombsText += '💣';
            ctx.fillText(bombsText, canvas.width - 10, 55);

            // Weapon indicator
            ctx.fillStyle = player.weapons[player.weaponLevel].color;
            ctx.font = '14px "Courier New"';
            ctx.fillText(player.weapons[player.weaponLevel].name, canvas.width - 10, 80);

            // Active power-ups
            let powerUpY = 110;
            ctx.font = '12px "Courier New"';
            ctx.textAlign = 'right';
            if (player.isShielded) {
                const remaining = Math.ceil((player.shieldTimer - Date.now()) / 1000);
                ctx.fillStyle = '#0ff';
                ctx.fillText(`Shield: ${remaining}s`, canvas.width - 10, powerUpY);
                powerUpY += 18;
            }
            if (player.rapidFire) {
                const remaining = Math.ceil((player.rapidFireTimer - Date.now()) / 1000);
                ctx.fillStyle = '#f44';
                ctx.fillText(`Rapid Fire: ${remaining}s`, canvas.width - 10, powerUpY);
                powerUpY += 18;
            }
            if (player.hasMagnet) {
                const remaining = Math.ceil((player.magnetTimer - Date.now()) / 1000);
                ctx.fillStyle = '#af0';
                ctx.fillText(`Magnet: ${remaining}s`, canvas.width - 10, powerUpY);
            }

            // Dash cooldown
            if (player.dashCooldown > 0) {
                const cooldownPercent = player.dashCooldown / 60;
                ctx.fillStyle = '#555';
                ctx.fillRect(10, canvas.height - 30, 100, 10);
                ctx.fillStyle = '#0ff';
                ctx.fillRect(10, canvas.height - 30, 100 * (1 - cooldownPercent), 10);
                ctx.fillStyle = '#fff';
                ctx.font = '10px "Courier New"';
                ctx.textAlign = 'left';
                ctx.fillText('DASH', 10, canvas.height - 35);
            } else {
                ctx.fillStyle = '#0ff';
                ctx.font = '10px "Courier New"';
                ctx.textAlign = 'left';
                ctx.fillText('DASH READY', 10, canvas.height - 20);
            }

            // Achievements
            for (let i = achievementQueue.length - 1; i >= 0; i--) {
                const ach = achievementQueue[i];
                ach.timer--;
                if (ach.timer <= 0) {
                    achievementQueue.splice(i, 1);
                    continue;
                }
                const alpha = Math.min(1, ach.timer / 30, (180 - ach.timer) / 30);
                ctx.globalAlpha = alpha;
                ctx.fillStyle = '#fd0';
                ctx.font = 'bold 16px "Courier New"';
                ctx.textAlign = 'center';
                ctx.fillText(`🏆 ${ach.title}`, canvas.width / 2, 100 + i * 25);
                ctx.globalAlpha = 1;
            }
        }

        // --- Update Functions ---
        function updatePlayer() {
            // Movement
            player.x += player.dx;
            player.y += player.dy;

            // Bounds
            if (player.x < 0) player.x = 0;
            if (player.x + player.width > canvas.width) player.x = canvas.width - player.width;
            if (player.y < canvas.height / 2) player.y = canvas.height / 2;
            if (player.y + player.height > canvas.height - 20) player.y = canvas.height - player.height - 20;

            // Timers
            if (player.isShielded && Date.now() > player.shieldTimer) player.isShielded = false;
            if (player.invincible && Date.now() > player.invincibleTimer) player.invincible = false;
            if (player.rapidFire && Date.now() > player.rapidFireTimer) player.rapidFire = false;
            if (player.hasMagnet && Date.now() > player.magnetTimer) player.hasMagnet = false;
            if (player.dashCooldown > 0) player.dashCooldown--;
            if (player.isDashing) {
                player.dashTimer--;
                if (player.dashTimer <= 0) player.isDashing = false;
            }

            // Combo timer
            if (comboTimer > 0) {
                comboTimer--;
                if (comboTimer <= 0) {
                    comboCount = 0;
                    comboMultiplier = 1;
                }
            }
        }

        function updateBullets() {
            for (let i = bullets.length - 1; i >= 0; i--) {
                const b = bullets[i];
                b.x += b.vx || 0;
                b.y -= b.speed;
                if (b.y < -b.height || b.x < 0 || b.x > canvas.width) {
                    bullets.splice(i, 1);
                }
            }
        }

        function updateEnemyBullets() {
            for (let i = enemyBullets.length - 1; i >= 0; i--) {
                const b = enemyBullets[i];
                b.x += b.vx;
                b.y += b.vy;
                if (b.y > canvas.height || b.y < 0 || b.x < 0 || b.x > canvas.width) {
                    enemyBullets.splice(i, 1);
                }
            }
        }

        function updateEnemies() {
            for (let i = enemies.length - 1; i >= 0; i--) {
                const e = enemies[i];
                
                switch(e.type) {
                    case ENEMY_TYPES.ASTEROID:
                        e.y += e.speed;
                        e.x += e.vx || 0;
                        e.rotation = (e.rotation || 0) + 0.02;
                        break;

                    case ENEMY_TYPES.UFO:
                        e.y += e.speed;
                        e.x += Math.sin(Date.now() / 500 + e.offset) * 2;
                        // Shooting
                        if (Date.now() - e.lastShot > 2000 && e.y > 50 && e.y < canvas.height - 200) {
                            const angle = Math.atan2(player.y - e.y, player.x - e.x);
                            enemyBullets.push({
                                x: e.x, y: e.y,
                                vx: Math.cos(angle) * 4,
                                vy: Math.sin(angle) * 4,
                                radius: 5
                            });
                            playSound(300, 'square', 0.1, 0.1);
                            e.lastShot = Date.now();
                        }
                        break;

                    case ENEMY_TYPES.HOMING_MINE:
                        const angle = Math.atan2(player.y - e.y, player.x - e.x);
                        e.x += Math.cos(angle) * e.speed;
                        e.y += Math.sin(angle) * e.speed;
                        break;

                    case ENEMY_TYPES.BOMBER:
                        e.y += e.speed;
                        e.x += Math.sin(e.y / 50) * 1;
                        // Drop bombs
                        if (Date.now() - e.lastShot > 1500) {
                            enemyBullets.push({
                                x: e.x, y: e.y + e.size,
                                vx: 0, vy: 3,
                                radius: 8
                            });
                            e.lastShot = Date.now();
                        }
                        break;
                }

                // Remove if off screen
                if (e.y > canvas.height + 50 || e.y < -100 || e.x < -100 || e.x > canvas.width + 100) {
                    enemies.splice(i, 1);
                    if (enemiesRemaining > 0) enemiesRemaining--;
                }
            }
        }

        function updateBoss() {
            if (!boss) return;

            // Movement pattern
            boss.patternTimer++;
            const phase = Math.floor(boss.patternTimer / 200) % 4;

            switch(phase) {
                case 0: // Side to side
                    boss.x += boss.moveDir * 2;
                    if (boss.x < 100 || boss.x > canvas.width - 100) boss.moveDir *= -1;
                    break;
                case 1: // Circle
                    boss.x = canvas.width/2 + Math.cos(boss.patternTimer / 30) * 150;
                    boss.y = 150 + Math.sin(boss.patternTimer / 30) * 50;
                    break;
                case 2: // Chase player
                    boss.x = lerp(boss.x, player.x, 0.02);
                    break;
                case 3: // Random
                    if (boss.patternTimer % 60 === 0) {
                        boss.targetX = randomRange(100, canvas.width - 100);
                    }
                    boss.x = lerp(boss.x, boss.targetX || boss.x, 0.03);
                    break;
            }

            // Shooting patterns
            if (Date.now() - boss.lastShot > boss.fireRate) {
                const attackType = Math.floor(Math.random() * 3);
                
                switch(attackType) {
                    case 0: // Spread shot
                        for (let i = -2; i <= 2; i++) {
                            const angle = Math.PI/2 + i * 0.2;
                            enemyBullets.push({
                                x: boss.x, y: boss.y + boss.size,
                                vx: Math.cos(angle) * 4,
                                vy: Math.sin(angle) * 4,
                                radius: 6
                            });
                        }
                        break;
                    case 1: // Aimed shot
                        const aimAngle = Math.atan2(player.y - boss.y, player.x - boss.x);
                        for (let i = 0; i < 3; i++) {
                            setTimeout(() => {
                                if (!boss) return;
                                enemyBullets.push({
                                    x: boss.x, y: boss.y + boss.size,
                                    vx: Math.cos(aimAngle) * 6,
                                    vy: Math.sin(aimAngle) * 6,
                                    radius: 8
                                });
                            }, i * 100);
                        }
                        break;
                    case 2: // Ring
                        for (let i = 0; i < 12; i++) {
                            const ringAngle = (i / 12) * Math.PI * 2;
                            enemyBullets.push({
                                x: boss.x, y: boss.y,
                                vx: Math.cos(ringAngle) * 3,
                                vy: Math.sin(ringAngle) * 3,
                                radius: 5
                            });
                        }
                        break;
                }
                playSound(200, 'sawtooth', 0.15, 0.1);
                boss.lastShot = Date.now();
            }
        }

        function updatePowerUps() {
            const playerCenterX = player.x + player.width / 2;
            const playerCenterY = player.y + player.height / 2;

            for (let i = powerUps.length - 1; i >= 0; i--) {
                const p = powerUps[i];
                
                // Magnet effect
                if (player.hasMagnet) {
                    const dist = distance(playerCenterX, playerCenterY, p.x, p.y);
                    if (dist < 150) {
                        const angle = Math.atan2(playerCenterY - p.y, playerCenterX - p.x);
                        p.x += Math.cos(angle) * 5;
                        p.y += Math.sin(angle) * 5;
                    }
                }
                
                p.y += p.speed;
                if (p.y > canvas.height + 20) {
                    powerUps.splice(i, 1);
                }
            }
        }

        // --- Creation Functions ---
        function createEnemy(type, x, y, options = {}) {
            const enemy = { type, x, y, ...options };

            switch(type) {
                case ENEMY_TYPES.ASTEROID:
                    enemy.size = options.size || randomRange(25, 50);
                    enemy.speed = options.speed || randomRange(1, 3);
                    enemy.vx = options.vx || randomRange(-0.5, 0.5);
                    enemy.health = options.health || (enemy.size > 40 ? 2 : 1);
                    enemy.maxHealth = enemy.health;
                    enemy.points = Math.floor(enemy.size);
                    enemy.isGold = Math.random() < 0.05;
                    enemy.vertices = [];
                    const segments = 10;
                    for (let i = 0; i < segments; i++) {
                        const angle = (i / segments) * Math.PI * 2;
                        const radius = enemy.size / 2 * randomRange(0.7, 1.3);
                        enemy.vertices.push({ x: Math.cos(angle) * radius, y: Math.sin(angle) * radius });
                    }
                    break;

                case ENEMY_TYPES.UFO:
                    enemy.size = options.size || 30;
                    enemy.speed = options.speed || 1;
                    enemy.offset = Math.random() * Math.PI * 2;
                    enemy.health = options.health || 3;
                    enemy.maxHealth = enemy.health;
                    enemy.points = 100;
                    enemy.lastShot = 0;
                    break;

                case ENEMY_TYPES.HOMING_MINE:
                    enemy.size = options.size || 20;
                    enemy.speed = options.speed || 1.5;
                    enemy.health = 1;
                    enemy.maxHealth = 1;
                    enemy.points = 75;
                    break;

                case ENEMY_TYPES.BOMBER:
                    enemy.size = options.size || 25;
                    enemy.speed = options.speed || 1.5;
                    enemy.health = 2;
                    enemy.maxHealth = 2;
                    enemy.points = 120;
                    enemy.lastShot = 0;
                    break;
            }

            enemies.push(enemy);
            return enemy;
        }

        function createBoss(waveNum) {
            boss = {
                x: canvas.width / 2,
                y: -100,
                size: 60 + waveNum * 5,
                health: 50 + waveNum * 20,
                maxHealth: 50 + waveNum * 20,
                speed: 2,
                moveDir: 1,
                patternTimer: 0,
                lastShot: 0,
                fireRate: Math.max(500, 1500 - waveNum * 100),
                points: 1000 + waveNum * 500
            };
            bossActive = true;

            // Animate boss entry
            const entryInterval = setInterval(() => {
                if (boss.y < 120) {
                    boss.y += 2;
                } else {
                    clearInterval(entryInterval);
                }
            }, 16);
        }

        function createExplosion(x, y, size, color = null) {
            playExplosionSound(size);
            triggerScreenShake(Math.min(size / 5, 10));
            
            const colors = color ? [color] : ['#ff0', '#f90', '#f60', '#f00'];
            for (let i = 0; i < size * 1.5; i++) {
                particles.push({
                    x, y,
                    vx: randomRange(-4, 4),
                    vy: randomRange(-4, 4),
                    size: randomRange(2, 6),
                    color: colors[Math.floor(Math.random() * colors.length)],
                    alpha: 1,
                    type: Math.random() < 0.3 ? 'spark' : 'square'
                });
            }
        }

        function createPowerUp(x, y, forceType = null) {
            if (Math.random() > 0.25 && !forceType) return; // 25% base drop rate

            let type;
            if (forceType) {
                type = forceType;
            } else {
                const rand = Math.random();
                if (rand < 0.35) type = 'COIN';
                else if (rand < 0.50) type = 'SHIELD';
                else if (rand < 0.65) type = 'RAPID_FIRE';
                else if (rand < 0.75) type = 'WEAPON_UP';
                else if (rand < 0.85) type = 'MAGNET';
                else if (rand < 0.92) type = 'NUKE';
                else type = 'EXTRA_LIFE';
            }

            const config = POWERUP_TYPES[type];
            powerUps.push({
                x, y,
                size: 18,
                speed: 1.5,
                type,
                color: config.color,
                symbol: config.symbol,
                name: config.name
            });
        }

        // --- Wave Management ---
        function startWave(waveNum) {
            wave = waveNum;
            enemiesRemaining = 10 + waveNum * 3;
            
            // Every 5 waves is a boss wave
            if (waveNum % 5 === 0) {
                gameState = GAME_STATES.BOSS_WARNING;
                playBossWarningSound();
                setTimeout(() => {
                    gameState = GAME_STATES.PLAYING;
                    createBoss(waveNum);
                    enemiesRemaining = 0;
                }, 2000);
            } else {
                spawnWaveEnemies(waveNum);
            }
        }

        function spawnWaveEnemies(waveNum) {
            let spawnDelay = 0;
            const spawnInterval = Math.max(300, 1000 - waveNum * 50);
            
            for (let i = 0; i < enemiesRemaining; i++) {
                setTimeout(() => {
                    if (gameState !== GAME_STATES.PLAYING) return;
                    
                    const rand = Math.random();
                    const x = randomRange(50, canvas.width - 50);
                    
                    if (waveNum >= 3 && rand < 0.15) {
                        createEnemy(ENEMY_TYPES.UFO, x, -40);
                    } else if (waveNum >= 5 && rand < 0.25) {
                        createEnemy(ENEMY_TYPES.HOMING_MINE, x, -30);
                    } else if (waveNum >= 7 && rand < 0.30) {
                        createEnemy(ENEMY_TYPES.BOMBER, x, -40);
                    } else {
                        const size = randomRange(20, 45 + waveNum);
                        createEnemy(ENEMY_TYPES.ASTEROID, x, -size, { size });
                    }
                }, spawnDelay);
                
                spawnDelay += spawnInterval + Math.random() * 500;
            }
        }

        function checkWaveComplete() {
            if (bossActive && boss && boss.health <= 0) {
                // Boss defeated
                createExplosion(boss.x, boss.y, 100);
                addFloatingText(`+${boss.points}`, boss.x, boss.y, '#ff0', 30);
                score += boss.points;
                coins += 50;
                stats.bossesDefeated++;
                addAchievement(`Boss Wave ${wave} Cleared!`);
                
                boss = null;
                bossActive = false;
                
                setTimeout(() => {
                    if (gameState === GAME_STATES.PLAYING) {
                        showShop();
                    }
                }, 1500);
                return;
            }

            if (!bossActive && enemies.length === 0 && enemiesRemaining <= 0) {
                addFloatingText(`Wave ${wave} Complete!`, canvas.width/2, canvas.height/2, '#0f0', 30);
                setTimeout(() => {
                    if (gameState === GAME_STATES.PLAYING) {
                        showShop();
                    }
                }, 1500);
            }
        }

        // --- Shop System ---
        const shopItems = [
            { name: 'Extra Life', cost: 100, action: () => { if (lives < maxLives) { lives++; return true; } return false; }, desc: 'Gain 1 life' },
            { name: 'Max Lives +1', cost: 200, action: () => { maxLives++; lives++; return true; }, desc: 'Increase max lives' },
            { name: 'Weapon Upgrade', cost: 150, action: () => { if (player.weaponLevel < 3) { player.weaponLevel++; return true; } return false; }, desc: 'Better weapon' },
            { name: 'Extra Bomb', cost: 75, action: () => { if (player.bombs < player.maxBombs) { player.bombs++; return true; } return false; }, desc: 'Gain 1 bomb' },
            { name: 'Speed Boost', cost: 100, action: () => { player.speed += 0.5; return true; }, desc: 'Move faster' },
            { name: 'Full Heal', cost: 150, action: () => { lives = maxLives; return true; }, desc: 'Restore all lives' }
        ];
        let selectedShopItem = 0;

        function showShop() {
            gameState = GAME_STATES.SHOP;
            selectedShopItem = 0;
        }

        function drawShop() {
            ctx.fillStyle = 'rgba(0, 0, 20, 0.95)';
            ctx.fillRect(0, 0, canvas.width, canvas.height);

            ctx.fillStyle = '#0ff';
            ctx.font = 'bold 36px "Courier New"';
            ctx.textAlign = 'center';
            ctx.fillText('UPGRADE SHOP', canvas.width / 2, 80);

            ctx.fillStyle = '#fd0';
            ctx.font = '24px "Courier New"';
            ctx.fillText(`Coins: ${coins}`, canvas.width / 2, 120);

            ctx.font = '18px "Courier New"';
            ctx.fillStyle = '#888';
            ctx.fillText('↑↓ Select | Enter to Buy | Space to Skip', canvas.width / 2, canvas.height - 50);

            const startY = 180;
            const itemHeight = 80;

            shopItems.forEach((item, index) => {
                const y = startY + index * itemHeight;
                const isSelected = index === selectedShopItem;
                const canAfford = coins >= item.cost;

                // Background
                ctx.fillStyle = isSelected ? 'rgba(0, 255, 255, 0.2)' : 'rgba(255, 255, 255, 0.05)';
                ctx.fillRect(50, y, canvas.width - 100, itemHeight - 10);

                if (isSelected) {
                    ctx.strokeStyle = '#0ff';
                    ctx.lineWidth = 2;
                    ctx.strokeRect(50, y, canvas.width - 100, itemHeight - 10);
                }

                // Item name
                ctx.fillStyle = canAfford ? '#fff' : '#666';
                ctx.font = 'bold 20px "Courier New"';
                ctx.textAlign = 'left';
                ctx.fillText(item.name, 70, y + 25);

                // Description
                ctx.fillStyle = '#888';
                ctx.font = '14px "Courier New"';
                ctx.fillText(item.desc, 70, y + 50);

                // Cost
                ctx.fillStyle = canAfford ? '#fd0' : '#633';
                ctx.font = 'bold 20px "Courier New"';
                ctx.textAlign = 'right';
                ctx.fillText(`● ${item.cost}`, canvas.width - 70, y + 35);
            });
        }

        function handleShopInput(key) {
            if (key === 'ArrowUp' || key === 'KeyW') {
                selectedShopItem = (selectedShopItem - 1 + shopItems.length) % shopItems.length;
                playSound(400, 'sine', 0.05);
            } else if (key === 'ArrowDown' || key === 'KeyS') {
                selectedShopItem = (selectedShopItem + 1) % shopItems.length;
                playSound(400, 'sine', 0.05);
            } else if (key === 'Enter') {
                const item = shopItems[selectedShopItem];
                if (coins >= item.cost && item.action()) {
                    coins -= item.cost;
                    playPowerUpSound();
                    addFloatingText(item.name + '!', canvas.width/2, canvas.height/2, '#0f0', 24);
                } else {
                    playSound(100, 'square', 0.2);
                }
            } else if (key === 'Space') {
                gameState = GAME_STATES.PLAYING;
                startWave(wave + 1);
            }
        }

        // --- Collision Detection ---
        function checkCollisions() {
            const playerCenterX = player.x + player.width / 2;
            const playerCenterY = player.y + player.height / 2;

            // Bullets vs Enemies
            for (let i = bullets.length - 1; i >= 0; i--) {
                const b = bullets[i];
                
                for (let j = enemies.length - 1; j >= 0; j--) {
                    const e = enemies[j];
                    const dist = distance(b.x + b.width/2, b.y, e.x, e.y);
                    
                    if (dist < e.size / 2 + 10) {
                        e.health--;
                        stats.shotsHit++;
                        
                        // Small hit effect
                        for (let k = 0; k < 3; k++) {
                            particles.push({
                                x: b.x, y: b.y,
                                vx: randomRange(-2, 2),
                                vy: randomRange(-2, 2),
                                size: 3,
                                color: '#ff0',
                                alpha: 1
                            });
                        }
                        
                        if (!b.isLaser || b.pierced) {
                            bullets.splice(i, 1);
                        } else {
                            b.pierced = true;
                        }

                        if (e.health <= 0) {
                            destroyEnemy(e, j);
                        }
                        break;
                    }
                }

                // Bullets vs Boss
                if (boss && bullets[i]) {
                    const dist = distance(b.x + b.width/2, b.y, boss.x, boss.y);
                    if (dist < boss.size) {
                        boss.health--;
                        stats.shotsHit++;
                        
                        for (let k = 0; k < 5; k++) {
                            particles.push({
                                x: b.x, y: b.y,
                                vx: randomRange(-3, 3),
                                vy: randomRange(-3, 3),
                                size: 4,
                                color: '#f00',
                                alpha: 1
                            });
                        }

                        if (!b.isLaser) bullets.splice(i, 1);
                    }
                }
            }

            // Player vs Enemies
            if (!player.isShielded && !player.invincible && !player.isDashing) {
                for (let i = enemies.length - 1; i >= 0; i--) {
                    const e = enemies[i];
                    const dist = distance(playerCenterX, playerCenterY, e.x, e.y);
                    
                    if (dist < e.size / 2 + player.width / 3) {
                        createExplosion(playerCenterX, playerCenterY, 40);
                        enemies.splice(i, 1);
                        if (enemiesRemaining > 0) enemiesRemaining--;
                        handlePlayerHit();
                        break;
                    }
                }

                // Player vs Boss
                if (boss) {
                    const dist = distance(playerCenterX, playerCenterY, boss.x, boss.y);
                    if (dist < boss.size + player.width / 3) {
                        createExplosion(playerCenterX, playerCenterY, 40);
                        handlePlayerHit();
                    }
                }
            }

            // Player vs Enemy Bullets
            if (!player.isShielded && !player.invincible && !player.isDashing) {
                for (let i = enemyBullets.length - 1; i >= 0; i--) {
                    const b = enemyBullets[i];
                    const dist = distance(playerCenterX, playerCenterY, b.x, b.y);
                    
                    if (dist < b.radius + player.width / 3) {
                        createExplosion(playerCenterX, playerCenterY, 30);
                        enemyBullets.splice(i, 1);
                        handlePlayerHit();
                        break;
                    }
                }
            }

            // Shield destroys enemy bullets
            if (player.isShielded) {
                for (let i = enemyBullets.length - 1; i >= 0; i--) {
                    const b = enemyBullets[i];
                    const dist = distance(playerCenterX, playerCenterY, b.x, b.y);
                    if (dist < 50) {
                        createExplosion(b.x, b.y, 10, '#0ff');
                        enemyBullets.splice(i, 1);
                    }
                }
            }

            // Player vs Power-ups
            for (let i = powerUps.length - 1; i >= 0; i--) {
                const p = powerUps[i];
                const dist = distance(playerCenterX, playerCenterY, p.x, p.y);
                
                if (dist < p.size + player.width / 2) {
                    activatePowerUp(p);
                    powerUps.splice(i, 1);
                    stats.powerUpsCollected++;
                }
            }
        }

        function destroyEnemy(enemy, index) {
            createExplosion(enemy.x, enemy.y, enemy.size);
            
            // Combo system
            comboCount++;
            comboTimer = 90; // 1.5 seconds
            comboMultiplier = 1 + (comboCount - 1) * 0.1;
            if (comboCount > stats.maxCombo) stats.maxCombo = comboCount;
            
            // Score
            const points = Math.floor(enemy.points * comboMultiplier);
            score += points;
            addFloatingText(`+${points}`, enemy.x, enemy.y, comboCount > 5 ? '#ff0' : '#fff');
            
            // Coins from gold asteroids
            if (enemy.isGold) {
                coins += 10;
                addFloatingText('+10 ●', enemy.x, enemy.y - 20, '#fd0');
            }

            // Split large asteroids
            if (enemy.type === ENEMY_TYPES.ASTEROID && enemy.size > 35) {
                for (let k = 0; k < 2; k++) {
                    createEnemy(ENEMY_TYPES.ASTEROID, enemy.x, enemy.y, {
                        size: enemy.size * 0.5,
                        speed: enemy.speed * 1.2,
                        vx: randomRange(-2, 2),
                        health: 1
                    });
                }
            }

            createPowerUp(enemy.x, enemy.y);
            enemies.splice(index, 1);
            stats.enemiesKilled++;
            
            if (enemiesRemaining > 0) enemiesRemaining--;

            // Achievements
            if (stats.enemiesKilled === 100) addAchievement('Century!');
            if (comboCount === 10) addAchievement('Combo Master!');
        }

        function activatePowerUp(powerUp) {
            playPowerUpSound();
            addFloatingText(powerUp.name, powerUp.x, powerUp.y, powerUp.color);

            switch(powerUp.type) {
                case 'SHIELD':
                    player.isShielded = true;
                    player.shieldTimer = Date.now() + 8000;
                    break;
                case 'RAPID_FIRE':
                    player.rapidFire = true;
                    player.rapidFireTimer = Date.now() + 6000;
                    break;
                case 'WEAPON_UP':
                    if (player.weaponLevel < 3) player.weaponLevel++;
                    break;
                case 'EXTRA_LIFE':
                    if (lives < maxLives) lives++;
                    break;
                case 'NUKE':
                    useBomb();
                    break;
                case 'MAGNET':
                    player.hasMagnet = true;
                    player.magnetTimer = Date.now() + 10000;
                    break;
                case 'COIN':
                    coins += 5;
                    break;
            }
        }

        function handlePlayerHit() {
            playSound(150, 'sawtooth', 0.4, 0.3);
            lives--;
            comboCount = 0;
            comboMultiplier = 1;

            if (lives <= 0) {
                gameOver();
            } else {
                player.invincible = true;
                player.invincibleTimer = Date.now() + 3000;
            }
        }

        function useBomb() {
            if (player.bombs <= 0) return;
            player.bombs--;

            playSound(80, 'sawtooth', 0.5, 0.3);
            triggerScreenShake(20);

            // Flash effect
            ctx.fillStyle = '#fff';
            ctx.fillRect(0, 0, canvas.width, canvas.height);

            // Destroy all enemies
            enemies.forEach(e => {
                createExplosion(e.x, e.y, e.size);
                score += e.points;
            });
            enemies = [];

            // Destroy all enemy bullets
            enemyBullets.forEach(b => {
                createExplosion(b.x, b.y, 10, '#f55');
            });
            enemyBullets = [];

            // Damage boss
            if (boss) {
                boss.health -= 10;
                createExplosion(boss.x, boss.y, 50);
            }
        }

        function dash() {
            if (player.dashCooldown > 0 || player.isDashing) return;
            
            player.isDashing = true;
            player.dashTimer = 10;
            player.dashCooldown = 60;
            player.invincible = true;
            player.invincibleTimer = Date.now() + 200;
            
            playSound(500, 'sine', 0.15);
            
            // Dash boost
            if (player.dx !== 0) {
                player.x += player.dx * 8;
            }
        }

        function shoot() {
            const currentTime = Date.now();
            const currentFireRate = fireRate / (player.rapidFire ? 2.5 : 1);
            
            if (currentTime - lastShotTime < currentFireRate) return;
            
            const weapon = player.weapons[player.weaponLevel];
            
            if (weapon.isLaser) {
                // Laser weapon
                bullets.push({
                    x: player.x + player.width / 2,
                    y: player.y - 500,
                    width: 8,
                    height: 500,
                    speed: 0,
                    isLaser: true,
                    color: weapon.color
                });
                playSound(800, 'sawtooth', 0.15, 0.1);
            } else {
                // Regular bullets
                const bulletCount = weapon.bullets;
                const spread = weapon.spread;
                
                for (let i = 0; i < bulletCount; i++) {
                    const offset = bulletCount === 1 ? 0 : (i - (bulletCount - 1) / 2) * spread;
                    const angle = -Math.PI / 2 + (offset * Math.PI / 180);
                    
                    bullets.push({
                        x: player.x + player.width / 2 - 3,
                        y: player.y,
                        width: 6,
                        height: 18,
                        speed: 12,
                        vx: Math.cos(angle) * 12 - Math.sin(angle) * 12,
                        color: weapon.color
                    });
                }
                playSound(600, 'triangle', 0.08, 0.1);
            }
            
            lastShotTime = currentTime;
            stats.shotsFired++;
        }

        // --- Game State Functions ---
        function gameOver() {
            gameState = GAME_STATES.GAME_OVER;
            
            if (score > highScore) {
                highScore = score;
                localStorage.setItem('cosmicAvengerUltimateHighScore', highScore);
            }
            totalCoins += coins;
            localStorage.setItem('cosmicAvengerTotalCoins', totalCoins);
        }

        function resetGame() {
            score = 0;
            coins = 0;
            lives = 3;
            maxLives = 5;
            wave = 0;
            enemiesRemaining = 0;
            bossActive = false;
            boss = null;
            comboCount = 0;
            comboMultiplier = 1;
            
            player.x = canvas.width / 2 - player.width / 2;
            player.y = canvas.height - 80;
            player.weaponLevel = 0;
            player.bombs = 2;
            player.speed = 6;
            player.isShielded = false;
            player.invincible = false;
            player.rapidFire = false;
            player.hasMagnet = false;
            
            bullets = [];
            enemyBullets = [];
            enemies = [];
            particles = [];
            powerUps = [];
            floatingTexts = [];
            achievementQueue = [];
            
            stats = {
                enemiesKilled: 0,
                shotsFired: 0,
                shotsHit: 0,
                powerUpsCollected: 0,
                bossesDefeated: 0,
                maxCombo: 0,
                timePlayed: 0
            };
            
            gameState = GAME_STATES.PLAYING;
            startWave(1);
        }

        // --- Screen Drawing Functions ---
        function drawStartScreen() {
            drawStarfield();
            
            ctx.fillStyle = 'rgba(0, 0, 20, 0.8)';
            ctx.fillRect(0, 0, canvas.width, canvas.height);

            // Title
            ctx.save();
            const titleGradient = ctx.createLinearGradient(0, 250, 0, 350);
            titleGradient.addColorStop(0, '#0ff');
            titleGradient.addColorStop(0.5, '#fff');
            titleGradient.addColorStop(1, '#0ff');
            ctx.fillStyle = titleGradient;
            ctx.font = 'bold 42px "Courier New"';
            ctx.textAlign = 'center';
            ctx.fillText('COSMIC AVENGER', canvas.width / 2, 280);
            ctx.font = 'bold 24px "Courier New"';
            ctx.fillStyle = '#f90';
            ctx.fillText('ULTIMATE EDITION', canvas.width / 2, 320);
            ctx.restore();

            // Instructions
            ctx.fillStyle = '#888';
            ctx.font = '16px "Courier New"';
            const instructions = [
                '← → or A D : Move',
                'SPACE : Shoot',
                'B : Bomb',
                'SHIFT : Dash',
                'P : Pause'
            ];
            instructions.forEach((text, i) => {
                ctx.fillText(text, canvas.width / 2, 400 + i * 25);
            });

            // High score
            ctx.fillStyle = '#fd0';
            ctx.font = '20px "Courier New"';
            ctx.fillText(`High Score: ${highScore}`, canvas.width / 2, 560);
            ctx.fillText(`Total Coins: ${totalCoins}`, canvas.width / 2, 590);

            // Start prompt
            ctx.fillStyle = Math.floor(Date.now() / 500) % 2 ? '#0ff' : '#fff';
            ctx.font = 'bold 22px "Courier New"';
            ctx.fillText('Click or Press SPACE to Start', canvas.width / 2, 680);
        }

        function drawBossWarning() {
            ctx.fillStyle = `rgba(255, 0, 0, ${0.3 + Math.sin(Date.now() / 100) * 0.2})`;
            ctx.fillRect(0, 0, canvas.width, canvas.height);

            ctx.fillStyle = '#fff';
            ctx.font = 'bold 48px "Courier New"';
            ctx.textAlign = 'center';
            ctx.fillText('⚠ WARNING ⚠', canvas.width / 2, canvas.height / 2 - 30);
            ctx.font = 'bold 36px "Courier New"';
            ctx.fillText('BOSS APPROACHING', canvas.width / 2, canvas.height / 2 + 30);
        }

        function drawPauseScreen() {
            ctx.fillStyle = 'rgba(0, 0, 0, 0.7)';
            ctx.fillRect(0, 0, canvas.width, canvas.height);

            ctx.fillStyle = '#fff';
            ctx.font = 'bold 48px "Courier New"';
            ctx.textAlign = 'center';
            ctx.fillText('PAUSED', canvas.width / 2, canvas.height / 2 - 50);
            
            ctx.font = '20px "Courier New"';
            ctx.fillText('Press P to Resume', canvas.width / 2, canvas.height / 2 + 20);
            
            // Stats
            ctx.font = '16px "Courier New"';
            ctx.fillStyle = '#888';
            ctx.fillText(`Enemies Killed: ${stats.enemiesKilled}`, canvas.width / 2, canvas.height / 2 + 80);
            const accuracy = stats.shotsFired > 0 ? Math.floor((stats.shotsHit / stats.shotsFired) * 100) : 0;
            ctx.fillText(`Accuracy: ${accuracy}%`, canvas.width / 2, canvas.height / 2 + 105);
            ctx.fillText(`Max Combo: ${stats.maxCombo}`, canvas.width / 2, canvas.height / 2 + 130);
        }

        function drawGameOverScreen() {
            ctx.fillStyle = 'rgba(0, 0, 0, 0.85)';
            ctx.fillRect(0, 0, canvas.width, canvas.height);

            ctx.fillStyle = '#f00';
            ctx.font = 'bold 50px "Courier New"';
            ctx.textAlign = 'center';
            ctx.fillText('GAME OVER', canvas.width / 2, 200);

            // Score
            ctx.fillStyle = '#fff';
            ctx.font = '30px "Courier New"';
            ctx.fillText(`Score: ${score}`, canvas.width / 2, 280);
            
            if (score >= highScore && score > 0) {
                ctx.fillStyle = '#fd0';
                ctx.font = 'bold 24px "Courier New"';
                ctx.fillText('🏆 NEW HIGH SCORE! 🏆', canvas.width / 2, 320);
            }

            // Stats
            ctx.fillStyle = '#888';
            ctx.font = '18px "Courier New"';
            const statsY = 380;
            ctx.fillText(`Wave Reached: ${wave}`, canvas.width / 2, statsY);
            ctx.fillText(`Enemies Killed: ${stats.enemiesKilled}`, canvas.width / 2, statsY + 30);
            const accuracy = stats.shotsFired > 0 ? Math.floor((stats.shotsHit / stats.shotsFired) * 100) : 0;
            ctx.fillText(`Accuracy: ${accuracy}%`, canvas.width / 2, statsY + 60);
            ctx.fillText(`Max Combo: ${stats.maxCombo}`, canvas.width / 2, statsY + 90);
            ctx.fillText(`Bosses Defeated: ${stats.bossesDefeated}`, canvas.width / 2, statsY + 120);
            ctx.fillText(`Coins Earned: ${coins}`, canvas.width / 2, statsY + 150);

            // Restart
            ctx.fillStyle = Math.floor(Date.now() / 500) % 2 ? '#0ff' : '#fff';
            ctx.font = 'bold 22px "Courier New"';
            ctx.fillText('Click or Press SPACE to Restart', canvas.width / 2, 620);
        }

        // --- Main Game Loop ---
        function gameLoop() {
            // Apply screen shake
            ctx.save();
            if (screenShake > 0) {
                ctx.translate(
                    randomRange(-screenShake, screenShake),
                    randomRange(-screenShake, screenShake)
                );
                screenShake *= 0.9;
                if (screenShake < 0.5) screenShake = 0;
            }

            ctx.clearRect(-10, -10, canvas.width + 20, canvas.height + 20);

            switch(gameState) {
                case GAME_STATES.START:
                    drawStartScreen();
                    break;

                case GAME_STATES.PLAYING:
                case GAME_STATES.BOSS_WARNING:
                    drawStarfield();
                    drawParticles();
                    drawPowerUps();
                    drawBullets();
                    drawEnemyBullets();
                    drawEnemies();
                    drawBoss();
                    drawPlayer();
                    drawFloatingTexts();
                    drawUI();

                    if (gameState === GAME_STATES.PLAYING) {
                        updatePlayer();
                        updateBullets();
                        updateEnemyBullets();
                        updateEnemies();
                        updateBoss();
                        updatePowerUps();
                        checkCollisions();
                        checkWaveComplete();
                        stats.timePlayed++;
                    } else {
                        drawBossWarning();
                    }
                    break;

                case GAME_STATES.PAUSED:
                    drawStarfield();
                    drawParticles();
                    drawPowerUps();
                    drawBullets();
                    drawEnemyBullets();
                    drawEnemies();
                    drawBoss();
                    drawPlayer();
                    drawUI();
                    drawPauseScreen();
                    break;

                case GAME_STATES.SHOP:
                    drawShop();
                    break;

                case GAME_STATES.GAME_OVER:
                    drawStarfield();
                    drawParticles();
                    drawGameOverScreen();
                    break;
            }

            ctx.restore();
            requestAnimationFrame(gameLoop);
        }

        // --- Input Handling ---
        const keys = {};

        document.addEventListener('keydown', e => {
            keys[e.code] = true;

            if (e.code === 'Space') e.preventDefault();

            if (gameState === GAME_STATES.START && (e.code === 'Space' || e.code === 'Enter')) {
                resetGame();
            } else if (gameState === GAME_STATES.GAME_OVER && (e.code === 'Space' || e.code === 'Enter')) {
                resetGame();
            } else if (gameState === GAME_STATES.PLAYING) {
                if (e.code === 'KeyP') {
                    gameState = GAME_STATES.PAUSED;
                } else if (e.code === 'KeyB') {
                    useBomb();
                } else if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
                    dash();
                }
            } else if (gameState === GAME_STATES.PAUSED && e.code === 'KeyP') {
                gameState = GAME_STATES.PLAYING;
            } else if (gameState === GAME_STATES.SHOP) {
                handleShopInput(e.code);
            }
        });

        document.addEventListener('keyup', e => {
            keys[e.code] = false;
        });

        function handleInput() {
            if (gameState !== GAME_STATES.PLAYING) return;

            player.dx = 0;
            player.dy = 0;

            if (keys['ArrowLeft'] || keys['KeyA']) player.dx = -player.speed;
            if (keys['ArrowRight'] || keys['KeyD']) player.dx = player.speed;
            if (keys['ArrowUp'] || keys['KeyW']) player.dy = -player.speed * 0.7;
            if (keys['ArrowDown'] || keys['KeyS']) player.dy = player.speed * 0.7;
            if (keys['Space']) shoot();
        }

        setInterval(handleInput, 1000 / 60);

        // Click handling
        canvas.addEventListener('click', () => {
            if (audioCtx.state === 'suspended') audioCtx.resume();
            
            if (gameState === GAME_STATES.START) {
                resetGame();
            } else if (gameState === GAME_STATES.GAME_OVER) {
                resetGame();
            }
        });

        // --- Mobile Controls ---
        const leftBtn = document.getElementById('leftBtn');
        const rightBtn = document.getElementById('rightBtn');
        const fireBtn = document.getElementById('fireBtn');
        const bombBtn = document.getElementById('bombBtn');

        let mobileInterval = null;

        function startMobileAction(action) {
            if (mobileInterval) clearInterval(mobileInterval);
            action();
            mobileInterval = setInterval(action, 50);
        }

        function stopMobileAction() {
            if (mobileInterval) {
                clearInterval(mobileInterval);
                mobileInterval = null;
            }
            player.dx = 0;
        }

        leftBtn?.addEventListener('touchstart', e => {
            e.preventDefault();
            startMobileAction(() => { player.dx = -player.speed; });
        });
        leftBtn?.addEventListener('touchend', stopMobileAction);

        rightBtn?.addEventListener('touchstart', e => {
            e.preventDefault();
            startMobileAction(() => { player.dx = player.speed; });
        });
        rightBtn?.addEventListener('touchend', stopMobileAction);

        fireBtn?.addEventListener('touchstart', e => {
            e.preventDefault();
            if (gameState === GAME_STATES.START) {
                resetGame();
            } else if (gameState === GAME_STATES.GAME_OVER) {
                resetGame();
            } else {
                startMobileAction(shoot);
            }
        });
        fireBtn?.addEventListener('touchend', stopMobileAction);

        bombBtn?.addEventListener('touchstart', e => {
            e.preventDefault();
            useBomb();
        });

        // --- Start the Game ---
        gameLoop();
