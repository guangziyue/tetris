// 游戏配置
const COLS = 10;
const ROWS = 20;
const BLOCK_SIZE = 30;

// 方块形状定义
const SHAPES = [
    // I
    [[1, 1, 1, 1]],
    // O
    [[1, 1], [1, 1]],
    // T
    [[0, 1, 0], [1, 1, 1]],
    // S
    [[0, 1, 1], [1, 1, 0]],
    // Z
    [[1, 1, 0], [0, 1, 1]],
    // J
    [[1, 0, 0], [1, 1, 1]],
    // L
    [[0, 0, 1], [1, 1, 1]]
];

// 方块颜色
const COLORS = [
    '#00f0f0', '#f0f000', '#a000f0', '#00f000',
    '#f00000', '#0000f0', '#f0a000'
];

class TetrisGame {
    constructor() {
        this.canvas = document.getElementById('game-board');
        this.ctx = this.canvas.getContext('2d');
        this.nextCanvas = document.getElementById('next-piece');
        this.nextCtx = this.nextCanvas.getContext('2d');
        
        this.board = [];
        this.currentPiece = null;
        this.nextPiece = null;
        this.score = 0;
        this.level = 1;
        this.lines = 0;
        this.gameRunning = false;
        this.gamePaused = false;
        this.dropTime = 0;
        this.baseInterval = 500;
        this.dropInterval = 500;
        this.gameStartTime = 0;
        this.gameTime = 0;
        this.timeInterval = null;
        this.piecesPlaced = 0;
        this.pauseStartTime = 0;
        
        // 用户信息
        this.currentUser = {
            username: '玩家',
            signature: ''
        };
        
        // 道具系统
        this.powerups = {
            skip: 0,
            clearLine: 0,
            clearBlock: 0,
            slow: 0
        };
        this.slowEffectActive = false;
        this.slowEffectEndTime = 0;
        
        // 关卡系统
        this.maxLevel = 10;
        this.levelTargets = [10, 15, 20, 25, 30, 35, 40, 45, 50, 60]; // 每关目标行数
        this.currentLevelLines = 0; // 当前关卡已消除行数
        this.selectedLevel = 1; // 选择的关卡
        this.unlockedLevels = new Set([1]); // 已解锁关卡
        this.completedLevels = new Set(); // 已完成关卡
        
        // 统计
        this.blocksCleared = 0; // 消灭的方块数
        this.consecutiveClears = 0; // 连续消除次数
        
        // 倒计时
        this.countdownTime = 0;
        this.countdownInterval = null;
        
        // 特效
        this.effectOverlay = document.getElementById('effect-overlay');
        this.trails = []; // 下落光亮轨迹
        
        this.initBoard();
        this.initUserModal();
        this.initLevelButtons();
        this.loadProgress();
        this.initEventListeners();
        this.loadLeaderboard();
        this.updateDisplay();
    }
    
    initBoard() {
        this.board = Array(ROWS).fill().map(() => Array(COLS).fill(0));
    }
    
    initUserModal() {
        const modal = document.getElementById('user-modal');
        const form = document.getElementById('user-form');
        const storedUser = localStorage.getItem('tetrisUser');
        
        if (storedUser) {
            this.currentUser = JSON.parse(storedUser);
            this.updateUserDisplay();
            modal.classList.add('hidden');
        } else {
            modal.classList.remove('hidden');
        }
        
        form.addEventListener('submit', (e) => {
            e.preventDefault();
            const username = document.getElementById('username').value.trim();
            const signature = document.getElementById('signature').value.trim();
            
            if (username) {
                this.currentUser = {
                    username: username,
                    signature: signature || ''
                };
                localStorage.setItem('tetrisUser', JSON.stringify(this.currentUser));
                this.updateUserDisplay();
                modal.classList.add('hidden');
            }
        });
        
        document.getElementById('settings-btn').addEventListener('click', () => {
            modal.classList.remove('hidden');
            document.getElementById('username').value = this.currentUser.username;
            document.getElementById('signature').value = this.currentUser.signature;
        });
    }
    
    updateUserDisplay() {
        document.getElementById('current-username').textContent = this.currentUser.username;
        const signatureEl = document.getElementById('current-signature');
        if (this.currentUser.signature) {
            signatureEl.textContent = `"${this.currentUser.signature}"`;
        } else {
            signatureEl.textContent = '';
        }
    }
    
    initLevelButtons() {
        const container = document.getElementById('level-buttons');
        container.innerHTML = '';
        
        for (let i = 1; i <= this.maxLevel; i++) {
            const btn = document.createElement('button');
            btn.className = 'level-btn';
            btn.textContent = i;
            btn.dataset.level = i;
            
            if (this.unlockedLevels.has(i)) {
                if (this.completedLevels.has(i)) {
                    btn.classList.add('completed');
                } else {
                    btn.classList.add('unlocked');
                }
            } else {
                btn.disabled = true;
            }
            
            if (i === this.selectedLevel) {
                btn.classList.add('current');
            }
            
            btn.addEventListener('click', () => this.selectLevel(i));
            container.appendChild(btn);
        }
    }
    
    selectLevel(level) {
        if (!this.unlockedLevels.has(level) || this.gameRunning) return;
        
        this.selectedLevel = level;
        this.level = level;
        this.initLevelButtons();
        this.updateLevelDisplay();
    }
    
    loadProgress() {
        const progress = localStorage.getItem('tetrisProgress');
        if (progress) {
            const data = JSON.parse(progress);
            this.unlockedLevels = new Set(data.unlocked || [1]);
            this.completedLevels = new Set(data.completed || []);
        }
    }
    
    saveProgress() {
        localStorage.setItem('tetrisProgress', JSON.stringify({
            unlocked: Array.from(this.unlockedLevels),
            completed: Array.from(this.completedLevels)
        }));
    }
    
    initEventListeners() {
        document.getElementById('start-btn').addEventListener('click', () => this.startGame());
        document.getElementById('restart-btn').addEventListener('click', () => this.restartGame());
        document.getElementById('pause-btn').addEventListener('click', () => this.togglePause());
        document.getElementById('play-again-btn').addEventListener('click', () => this.restartGame());
        document.getElementById('clear-leaderboard-btn').addEventListener('click', () => this.clearLeaderboard());
        
        // 道具按钮
        document.getElementById('powerup-skip').addEventListener('click', () => this.usePowerup('skip'));
        document.getElementById('powerup-clear-line').addEventListener('click', () => this.usePowerup('clearLine'));
        document.getElementById('powerup-clear-block').addEventListener('click', () => this.usePowerup('clearBlock'));
        document.getElementById('powerup-slow').addEventListener('click', () => this.usePowerup('slow'));
        
        document.addEventListener('keydown', (e) => this.handleKeyPress(e));
    }
    
    handleKeyPress(e) {
        if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', ' '].includes(e.key)) {
            e.preventDefault();
        }
        
        if (!this.gameRunning || this.gamePaused) return;
        
        switch(e.key) {
            case 'ArrowLeft':
                this.movePiece(-1, 0);
                break;
            case 'ArrowRight':
                this.movePiece(1, 0);
                break;
            case 'ArrowDown':
                this.movePiece(0, 1);
                break;
            case 'ArrowUp':
                this.rotatePiece();
                break;
            case ' ':
                this.hardDrop();
                break;
        }
    }
    
    createPiece() {
        const shapeIndex = Math.floor(Math.random() * SHAPES.length);
        const shape = SHAPES[shapeIndex];
        return {
            shape: shape,
            color: COLORS[shapeIndex],
            x: Math.floor(COLS / 2) - Math.floor(shape[0].length / 2),
            y: 0
        };
    }
    
    startGame() {
        if (this.gameRunning) return;
        
        this.initBoard();
        this.score = 0;
        this.level = this.selectedLevel;
        this.lines = 0;
        this.currentLevelLines = 0;
        this.blocksCleared = 0;
        this.consecutiveClears = 0;
        this.baseInterval = 500;
        this.dropInterval = 500;
        this.gameRunning = true;
        this.gamePaused = false;
        this.gameStartTime = Date.now();
        this.gameTime = 0;
        this.piecesPlaced = 0;
        this.slowEffectActive = false;
        this.countdownTime = 0;
        this.trails = [];
        
        // 初始化道具（随机给予）
        this.powerups = {
            skip: Math.floor(Math.random() * 3),
            clearLine: Math.floor(Math.random() * 2),
            clearBlock: Math.floor(Math.random() * 2),
            slow: Math.floor(Math.random() * 2)
        };
        this.updatePowerupDisplay();
        
        this.currentPiece = this.createPiece();
        this.nextPiece = this.createPiece();
        
        document.getElementById('start-btn').disabled = true;
        document.getElementById('restart-btn').disabled = false;
        document.getElementById('pause-btn').disabled = false;
        document.getElementById('game-over').classList.add('hidden');
        
        // 隐藏关卡选择面板
        document.querySelector('.level-select-panel').style.display = 'none';
        
        this.startTimeCounter();
        this.startCountdown();
        this.updateLevelDisplay();
        this.gameLoop();
        this.updateDisplay();
    }
    
    startCountdown() {
        if (this.countdownInterval) clearInterval(this.countdownInterval);
        this.countdownTime = 0;
        this.countdownInterval = setInterval(() => {
            if (this.gameRunning && !this.gamePaused) {
                this.countdownTime++;
                this.updateCountdown();
            }
        }, 1000);
    }
    
    updateCountdown() {
        const minutes = Math.floor(this.countdownTime / 60);
        const seconds = this.countdownTime % 60;
        document.getElementById('countdown-display').textContent = 
            `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
    }
    
    updateLevelDisplay() {
        const target = this.levelTargets[this.level - 1] || 10;
        document.getElementById('current-level-display').textContent = `第${this.level}关`;
        document.getElementById('level-target').textContent = 
            `目标: ${this.currentLevelLines}/${target} 行`;
    }
    
    startTimeCounter() {
        if (this.timeInterval) clearInterval(this.timeInterval);
        this.timeInterval = setInterval(() => {
            if (this.gameRunning && !this.gamePaused) {
                this.gameTime = Math.floor((Date.now() - this.gameStartTime) / 1000);
                this.updateTimeDisplay();
            }
        }, 1000);
    }
    
    updateTimeDisplay() {
        const minutes = Math.floor(this.gameTime / 60);
        const seconds = this.gameTime % 60;
        document.getElementById('game-time').textContent = 
            `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
    }
    
    restartGame() {
        this.gameRunning = false;
        this.gamePaused = false;
        if (this.timeInterval) clearInterval(this.timeInterval);
        if (this.countdownInterval) clearInterval(this.countdownInterval);
        this.startGame();
    }
    
    togglePause() {
        if (!this.gameRunning) return;
        
        this.gamePaused = !this.gamePaused;
        const btn = document.getElementById('pause-btn');
        btn.textContent = this.gamePaused ? '继续' : '暂停';
        
        if (this.gamePaused) {
            this.pauseStartTime = Date.now();
        } else {
            if (this.pauseStartTime) {
                const pauseDuration = Date.now() - this.pauseStartTime;
                this.gameStartTime += pauseDuration;
                this.pauseStartTime = 0;
            }
            this.gameLoop();
        }
    }
    
    gameLoop() {
        if (!this.gameRunning || this.gamePaused) return;
        
        // 检查减速效果
        if (this.slowEffectActive && Date.now() > this.slowEffectEndTime) {
            this.slowEffectActive = false;
        }
        
        // 根据关卡调整速度
        this.updateLevelSpeed();
        
        const now = Date.now();
        if (now - this.dropTime > this.dropInterval) {
            this.dropPiece();
            this.dropTime = now;
        }
        
        this.draw();
        requestAnimationFrame(() => this.gameLoop());
    }
    
    updateLevelSpeed() {
        // 基础关卡速度：每关基础速度不同
        const baseSpeedByLevel = [500, 450, 400, 350, 300, 250, 200, 150, 120, 100];
        const baseSpeed = baseSpeedByLevel[Math.min(this.level - 1, baseSpeedByLevel.length - 1)] || 100;
        
        // 关卡内速度递增：根据当前关卡已消除行数
        const progressInLevel = this.currentLevelLines / (this.levelTargets[this.level - 1] || 10);
        const speedMultiplier = Math.max(0.3, 1 - progressInLevel * 0.5); // 从1倍速到0.3倍速（更快）
        
        // 基于已放置方块数量的额外加速
        const pieceAcceleration = Math.min(0.2, Math.floor(this.piecesPlaced / 20) * 0.03);
        
        // 减速效果
        if (this.slowEffectActive) {
            this.dropInterval = baseSpeed * speedMultiplier * 1.5; // 减速50%
        } else {
            this.dropInterval = baseSpeed * speedMultiplier * (1 - pieceAcceleration);
        }
        
        // 最快速度限制
        this.dropInterval = Math.max(50, this.dropInterval);
    }
    
    dropPiece() {
        if (!this.canMove(this.currentPiece, 0, 1)) {
            this.placePiece();
            this.clearLines();
            this.currentPiece = this.nextPiece;
            this.nextPiece = this.createPiece();
            
            if (this.isCollision(this.currentPiece)) {
                this.gameOver();
            }
        } else {
            // 添加下落光亮效果
            this.addTrailEffect();
            this.currentPiece.y++;
        }
    }
    
    addTrailEffect() {
        if (!this.currentPiece) return;
        
        // 为当前方块的每个部分添加轨迹
        for (let y = 0; y < this.currentPiece.shape.length; y++) {
            for (let x = 0; x < this.currentPiece.shape[y].length; x++) {
                if (this.currentPiece.shape[y][x]) {
                    const boardX = (this.currentPiece.x + x) * BLOCK_SIZE + BLOCK_SIZE / 2;
                    const boardY = (this.currentPiece.y + y) * BLOCK_SIZE;
                    
                    const trail = document.createElement('div');
                    trail.className = 'block-trail';
                    trail.style.left = boardX + 'px';
                    trail.style.top = boardY + 'px';
                    this.effectOverlay.appendChild(trail);
                    
                    setTimeout(() => trail.remove(), 300);
                }
            }
        }
    }
    
    movePiece(dx, dy) {
        if (this.canMove(this.currentPiece, dx, dy)) {
            this.currentPiece.x += dx;
            this.currentPiece.y += dy;
            this.draw();
            return true;
        }
        return false;
    }
    
    rotatePiece() {
        const rotated = this.rotate(this.currentPiece.shape);
        const testPiece = {
            ...this.currentPiece,
            shape: rotated
        };
        
        if (this.canMove(testPiece, 0, 0)) {
            this.currentPiece.shape = rotated;
            this.draw();
        }
    }
    
    rotate(matrix) {
        const rows = matrix.length;
        const cols = matrix[0].length;
        const rotated = Array(cols).fill().map(() => Array(rows).fill(0));
        
        for (let i = 0; i < rows; i++) {
            for (let j = 0; j < cols; j++) {
                rotated[j][rows - 1 - i] = matrix[i][j];
            }
        }
        
        return rotated;
    }
    
    hardDrop() {
        while (this.movePiece(0, 1)) {
            this.score += 2;
        }
        this.updateDisplay();
    }
    
    canMove(piece, dx, dy) {
        const newX = piece.x + dx;
        const newY = piece.y + dy;
        
        for (let y = 0; y < piece.shape.length; y++) {
            for (let x = 0; x < piece.shape[y].length; x++) {
                if (piece.shape[y][x]) {
                    const boardX = newX + x;
                    const boardY = newY + y;
                    
                    if (boardX < 0 || boardX >= COLS || boardY >= ROWS) {
                        return false;
                    }
                    
                    if (boardY >= 0 && this.board[boardY][boardX]) {
                        return false;
                    }
                }
            }
        }
        
        return true;
    }
    
    isCollision(piece) {
        return !this.canMove(piece, 0, 0);
    }
    
    placePiece() {
        for (let y = 0; y < this.currentPiece.shape.length; y++) {
            for (let x = 0; x < this.currentPiece.shape[y].length; x++) {
                if (this.currentPiece.shape[y][x]) {
                    const boardY = this.currentPiece.y + y;
                    const boardX = this.currentPiece.x + x;
                    
                    if (boardY >= 0) {
                        this.board[boardY][boardX] = this.currentPiece.color;
                    }
                }
            }
        }
        this.piecesPlaced++;
    }
    
    clearLines() {
        let linesCleared = 0;
        
        for (let y = ROWS - 1; y >= 0; y--) {
            if (this.board[y].every(cell => cell !== 0)) {
                // 统计消灭的方块数
                for (let x = 0; x < COLS; x++) {
                    if (this.board[y][x]) {
                        this.blocksCleared++;
                    }
                }
                
                this.board.splice(y, 1);
                this.board.unshift(Array(COLS).fill(0));
                linesCleared++;
                y++;
            }
        }
        
        if (linesCleared > 0) {
            this.lines += linesCleared;
            this.currentLevelLines += linesCleared;
            this.consecutiveClears++;
            
            const points = [0, 100, 300, 500, 800][linesCleared] || 0;
            this.score += points * this.level;
            
            // 显示消除特效
            this.showClearEffect(linesCleared);
            
            // 检查关卡目标
            const target = this.levelTargets[this.level - 1] || 10;
            if (this.currentLevelLines >= target) {
                // 完成当前关卡
                this.completeLevel();
            }
            
            this.updateDisplay();
            this.updateLevelDisplay();
        } else {
            this.consecutiveClears = 0;
        }
    }
    
    showClearEffect(linesCleared) {
        let effectText = '';
        let effectClass = '';
        
        if (this.consecutiveClears >= 3) {
            if (linesCleared === 1) {
                effectText = '三连！';
                effectClass = 'three-combo';
            } else if (linesCleared === 2) {
                effectText = '太棒了！';
                effectClass = 'excellent';
            } else if (linesCleared === 3) {
                effectText = '太棒了！';
                effectClass = 'amazing';
            } else if (linesCleared === 4) {
                effectText = '太棒了！';
                effectClass = 'awesome';
            }
        } else if (linesCleared >= 2) {
            effectText = '太棒了！';
            effectClass = 'excellent';
        }
        
        if (effectText) {
            const effect = document.createElement('div');
            effect.className = `effect-text ${effectClass}`;
            effect.textContent = effectText;
            this.effectOverlay.appendChild(effect);
            
            setTimeout(() => effect.remove(), 1500);
        }
    }
    
    completeLevel() {
        // 标记关卡完成
        this.completedLevels.add(this.level);
        this.saveProgress();
        
        // 解锁下一关
        if (this.level < this.maxLevel) {
            this.unlockedLevels.add(this.level + 1);
            this.saveProgress();
        }
        
        // 更新关卡按钮
        this.initLevelButtons();
        
        // 进入下一关或游戏结束
        if (this.level < this.maxLevel) {
            this.level++;
            this.currentLevelLines = 0;
            this.updateLevelDisplay();
            // 可以添加关卡完成提示
        } else {
            // 所有关卡完成
            this.gameOver();
        }
    }
    
    // 道具系统
    usePowerup(type) {
        if (!this.gameRunning || this.gamePaused) return;
        if (this.powerups[type] <= 0) return;
        
        switch(type) {
            case 'skip':
                this.skipCurrentPiece();
                break;
            case 'clearLine':
                this.clearBottomLine();
                break;
            case 'clearBlock':
                this.clearRandomBlocks();
                break;
            case 'slow':
                this.activateSlowEffect();
                break;
        }
        
        this.powerups[type]--;
        this.updatePowerupDisplay();
    }
    
    skipCurrentPiece() {
        this.currentPiece = this.nextPiece;
        this.nextPiece = this.createPiece();
        this.draw();
    }
    
    clearBottomLine() {
        // 清除最底下一行
        for (let x = 0; x < COLS; x++) {
            this.board[ROWS - 1][x] = 0;
        }
        // 让上面的方块下落
        for (let y = ROWS - 1; y > 0; y--) {
            for (let x = 0; x < COLS; x++) {
                if (this.board[y][x] === 0 && this.board[y - 1][x] !== 0) {
                    this.board[y][x] = this.board[y - 1][x];
                    this.board[y - 1][x] = 0;
                }
            }
        }
        this.draw();
    }
    
    clearRandomBlocks() {
        // 清除随机10个方块
        let cleared = 0;
        const maxClears = 10;
        
        while (cleared < maxClears) {
            const x = Math.floor(Math.random() * COLS);
            const y = Math.floor(Math.random() * ROWS);
            
            if (this.board[y][x] !== 0) {
                this.board[y][x] = 0;
                cleared++;
            }
        }
        
        // 让方块下落填补空隙
        for (let x = 0; x < COLS; x++) {
            let writePos = ROWS - 1;
            for (let y = ROWS - 1; y >= 0; y--) {
                if (this.board[y][x] !== 0) {
                    if (writePos !== y) {
                        this.board[writePos][x] = this.board[y][x];
                        this.board[y][x] = 0;
                    }
                    writePos--;
                }
            }
        }
        
        this.draw();
    }
    
    activateSlowEffect() {
        this.slowEffectActive = true;
        this.slowEffectEndTime = Date.now() + 5000; // 5秒减速效果
    }
    
    updatePowerupDisplay() {
        document.getElementById('skip-count').textContent = this.powerups.skip;
        document.getElementById('clear-line-count').textContent = this.powerups.clearLine;
        document.getElementById('clear-block-count').textContent = this.powerups.clearBlock;
        document.getElementById('slow-count').textContent = this.powerups.slow;
        
        // 更新按钮状态
        document.getElementById('powerup-skip').disabled = this.powerups.skip === 0;
        document.getElementById('powerup-clear-line').disabled = this.powerups.clearLine === 0;
        document.getElementById('powerup-clear-block').disabled = this.powerups.clearBlock === 0;
        document.getElementById('powerup-slow').disabled = this.powerups.slow === 0;
    }
    
    draw() {
        // 清空画布
        this.ctx.fillStyle = '#1a1a2e';
        this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
        
        // 绘制网格
        this.ctx.strokeStyle = '#2a2a3e';
        this.ctx.lineWidth = 1;
        for (let i = 0; i <= COLS; i++) {
            this.ctx.beginPath();
            this.ctx.moveTo(i * BLOCK_SIZE, 0);
            this.ctx.lineTo(i * BLOCK_SIZE, ROWS * BLOCK_SIZE);
            this.ctx.stroke();
        }
        for (let i = 0; i <= ROWS; i++) {
            this.ctx.beginPath();
            this.ctx.moveTo(0, i * BLOCK_SIZE);
            this.ctx.lineTo(COLS * BLOCK_SIZE, i * BLOCK_SIZE);
            this.ctx.stroke();
        }
        
        // 绘制已放置的方块
        for (let y = 0; y < ROWS; y++) {
            for (let x = 0; x < COLS; x++) {
                if (this.board[y][x]) {
                    this.drawBlock(x, y, this.board[y][x]);
                }
            }
        }
        
        // 绘制当前方块
        if (this.currentPiece) {
            for (let y = 0; y < this.currentPiece.shape.length; y++) {
                for (let x = 0; x < this.currentPiece.shape[y].length; x++) {
                    if (this.currentPiece.shape[y][x]) {
                        this.drawBlock(
                            this.currentPiece.x + x,
                            this.currentPiece.y + y,
                            this.currentPiece.color
                        );
                    }
                }
            }
        }
        
        // 绘制下一个方块
        this.drawNextPiece();
    }
    
    drawBlock(x, y, color) {
        this.ctx.fillStyle = color;
        this.ctx.fillRect(
            x * BLOCK_SIZE + 1,
            y * BLOCK_SIZE + 1,
            BLOCK_SIZE - 2,
            BLOCK_SIZE - 2
        );
        
        // 添加高光效果
        this.ctx.fillStyle = 'rgba(255, 255, 255, 0.3)';
        this.ctx.fillRect(
            x * BLOCK_SIZE + 1,
            y * BLOCK_SIZE + 1,
            BLOCK_SIZE - 2,
            (BLOCK_SIZE - 2) / 2
        );
        
        // 添加阴影效果
        this.ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
        this.ctx.fillRect(
            x * BLOCK_SIZE + 1,
            y * BLOCK_SIZE + (BLOCK_SIZE - 2) / 2,
            BLOCK_SIZE - 2,
            (BLOCK_SIZE - 2) / 2
        );
    }
    
    drawNextPiece() {
        this.nextCtx.fillStyle = '#f9fafb';
        this.nextCtx.fillRect(0, 0, this.nextCanvas.width, this.nextCanvas.height);
        
        if (this.nextPiece) {
            const blockSize = 20;
            const offsetX = (this.nextCanvas.width - this.nextPiece.shape[0].length * blockSize) / 2;
            const offsetY = (this.nextCanvas.height - this.nextPiece.shape.length * blockSize) / 2;
            
            for (let y = 0; y < this.nextPiece.shape.length; y++) {
                for (let x = 0; x < this.nextPiece.shape[y].length; x++) {
                    if (this.nextPiece.shape[y][x]) {
                        this.nextCtx.fillStyle = this.nextPiece.color;
                        this.nextCtx.fillRect(
                            offsetX + x * blockSize,
                            offsetY + y * blockSize,
                            blockSize - 1,
                            blockSize - 1
                        );
                    }
                }
            }
        }
    }
    
    updateDisplay() {
        document.getElementById('score').textContent = this.score;
        document.getElementById('level').textContent = `第${this.level}关`;
        document.getElementById('lines').textContent = this.lines;
        document.getElementById('blocks-cleared').textContent = this.blocksCleared;
    }
    
    gameOver() {
        this.gameRunning = false;
        if (this.timeInterval) clearInterval(this.timeInterval);
        if (this.countdownInterval) clearInterval(this.countdownInterval);
        
        document.getElementById('start-btn').disabled = false;
        document.getElementById('restart-btn').disabled = true;
        document.getElementById('pause-btn').disabled = true;
        
        // 显示关卡选择面板
        document.querySelector('.level-select-panel').style.display = 'block';
        
        const finalTime = this.formatTime(this.gameTime);
        document.getElementById('final-score').textContent = this.score;
        document.getElementById('final-level').textContent = `第${this.level}关`;
        document.getElementById('final-time').textContent = finalTime;
        document.getElementById('game-over').classList.remove('hidden');
        
        // 保存分数到排行榜
        this.saveScore(this.score, this.level, this.gameTime);
        
        // 更新关卡按钮
        this.initLevelButtons();
    }
    
    formatTime(seconds) {
        const minutes = Math.floor(seconds / 60);
        const secs = seconds % 60;
        return `${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    }
    
    saveScore(score, level, time) {
        const leaderboard = this.getLeaderboard();
        const now = new Date();
        const dateStr = now.toLocaleString('zh-CN');
        
        leaderboard.push({
            username: this.currentUser.username,
            signature: this.currentUser.signature,
            score: score,
            level: level,
            time: time,
            date: dateStr,
            timestamp: now.getTime()
        });
        
        // 按分数排序
        leaderboard.sort((a, b) => {
            if (b.score !== a.score) return b.score - a.score;
            if (b.level !== a.level) return b.level - a.level;
            return a.time - b.time;
        });
        
        // 只保留前50名
        if (leaderboard.length > 50) {
            leaderboard.splice(50);
        }
        
        localStorage.setItem('tetrisLeaderboard', JSON.stringify(leaderboard));
        this.loadLeaderboard();
    }
    
    getLeaderboard() {
        const stored = localStorage.getItem('tetrisLeaderboard');
        return stored ? JSON.parse(stored) : [];
    }
    
    loadLeaderboard() {
        const leaderboard = this.getLeaderboard();
        const listElement = document.getElementById('leaderboard-list');
        
        if (leaderboard.length === 0) {
            listElement.innerHTML = '<p class="empty-message">暂无记录</p>';
            return;
        }
        
        listElement.innerHTML = leaderboard.map((entry, index) => {
            const rank = index + 1;
            const rankClass = rank <= 3 ? `rank-${rank}` : '';
            const timeStr = this.formatTime(entry.time || 0);
            
            // 解析日期和时间
            const dateObj = entry.timestamp ? new Date(entry.timestamp) : new Date(entry.date);
            const dateStr = dateObj.toLocaleDateString('zh-CN');
            const timeStr2 = dateObj.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });
            
            return `
                <div class="leaderboard-item ${rankClass}">
                    <div class="leaderboard-header">
                        <div class="leaderboard-rank">#${rank}</div>
                        <div class="leaderboard-user">
                            <div class="leaderboard-username">${entry.username || '玩家'}</div>
                            ${entry.signature ? `<div class="leaderboard-signature">"${entry.signature}"</div>` : ''}
                        </div>
                        <div class="leaderboard-score">${entry.score}</div>
                    </div>
                    <div class="leaderboard-meta">
                        <span>第${entry.level || 1}关</span>
                        <span>${timeStr}</span>
                        <span>${dateStr} ${timeStr2}</span>
                    </div>
                </div>
            `;
        }).join('');
    }
    
    clearLeaderboard() {
        if (confirm('确定要清空排行榜吗？')) {
            localStorage.removeItem('tetrisLeaderboard');
            this.loadLeaderboard();
        }
    }
}

// 初始化游戏
const game = new TetrisGame();
