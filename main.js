class MainScene extends Phaser.Scene {
    
    constructor() {
        super("MainScene");
    }

    preload() {
        this.load.image('car', 'Assets/Car.png');
        this.load.tilemapTiledJSON('mapa', 'Mapy/Lvl1.json');
        this.load.image('coin', 'Assets/Coin.png');
        this.load.image('fuel', 'Assets/Canister.png');


    }

    create() {
        this.keyA = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.A);
        this.keyD = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.D);
        this.roofContacts = 0;
        this.wheelContacts = 0;
        this.isGameOver = false;
        this.body = null;
        this.frontWheel = null;
        this.rearWheel = null;



        // Car creation parameters
        let posX = 300;
        let posY = 300;
        this.coinCount = 0;
        this.coins = [];

        // Create car body (parts: floor and two barriers)
        let floor = Phaser.Physics.Matter.Matter.Bodies.rectangle(posX, posY, 100, 10, { label: "car" });
        let roof = Phaser.Physics.Matter.Matter.Bodies.rectangle(posX,posY-10,10,10,{ label: "roof" })
    

        // Combine the individual parts (floor and barriers) into a single compound object
        this.body = Phaser.Physics.Matter.Matter.Body.create({
            parts: [floor,roof],
            friction: 1,
            restitution: 0
        });

        // Add the body to the Matter.js world
        this.matter.world.add(this.body);

        // Create the front wheel (circle)
        this.frontWheel = this.matter.add.circle(posX + 35, posY + 25, 20, {
            friction: 1,
            restitution: 0
        });

        // Create the rear wheel (circle)
        this.rearWheel = this.matter.add.circle(posX - 35, posY + 25, 20, {
            friction: 1,
            restitution: 0
        });

        // Attach the front wheel to the car body with constraints
        this.matter.add.constraint(this.body, this.frontWheel, 20, 0, {
            pointA: { x: 30, y: 10 }
        });
        this.matter.add.constraint(this.body, this.frontWheel, 20, 0, {
            pointA: { x: 45, y: 10 }
        });

        // Attach the rear wheel to the car body with constraints
        this.matter.add.constraint(this.body, this.rearWheel, 20, 0, {
            pointA: { x: -30, y: 10 }
        });
        this.matter.add.constraint(this.body, this.rearWheel, 20, 0, {
            pointA: { x: -45, y: 10 }
        });

        // Create the car sprite (image) with the proper scaling
        this.carSprite = this.add.sprite(posX, posY, 'car').setScale(0.1);
        this.carSprite.setDepth(1); // Ensure the car sprite is drawn above the terrain

        // Load terrain data from the tilemap (Polyline)
        const map = this.make.tilemap({ key: 'mapa' });
        const layer = map.objects.find(l => l.name === "Object Layer 1");
        const poly = layer.objects.find(obj => obj.polyline);
        this.terrainPoints = poly.polyline.map(p => ({
            x: p.x + poly.x,
            y: p.y + poly.y
        }));

        this.coinText = this.add.text(16, 16, 'Mince: 0', {
            fontSize: '20px',
            fill: '#000'
        });
        this.coinText.setScrollFactor(0); // text se nepohybuje s kamerou
        
        this.coinsGenerated = false;

        this.fuel = 100;              // výchozí množství benzínu
        this.maxFuel = 100;           // maximum (kvůli přepalování)
        this.fuelConsumptionRate = 0.2;  // kolik ubývá za frame, když se hýbe
        this.lastFuelDecreaseTime = 0;    // čas posledního odečtu
        this.fuelText = this.add.text(16, 40, 'Benzín: 100', {
            fontSize: '20px',
            fill: '#000'
        });
        this.fuelBarBg = this.add.graphics().setScrollFactor(0);
        this.fuelBar = this.add.graphics().setScrollFactor(0);


        this.fuelPickups = []; // pole pro benzínové kanistry


        this.fuelPickups = [];
        this.terrainSegments = [];
        this.terrainGraphics = null;
        this.generateTerrainShape();

        // Static floor to prevent the car from falling out of the screen
        this.matter.add.rectangle(400, 610, 800, 20, { isStatic: true });

        this.matter.world.on("collisionstart", (event) => {
            for (let pair of event.pairs) {
                const bodyA = pair.bodyA;
                const bodyB = pair.bodyB;
        
                if ((bodyA.label === "roof" && bodyB.label === "terrain") || (bodyB.label === "roof" && bodyA.label === "terrain")) {
                    this.roofContacts++;
                }
        
                // Kolize roof s jinými věcmi (např. mince) – ignoruj
                // ...
        
                // Kolize s mincí
                const isCoin = bodyA.label === "coin" || bodyB.label === "coin";
                if (isCoin) {
                    const coinBody = bodyA.label === "coin" ? bodyA : bodyB;
                    const coinSprite = this.coins.find(c => c.body === coinBody);
        
                    if (coinSprite && !coinSprite.collected) {
                        coinSprite.collected = true;
                        coinSprite.destroy();
                        this.coinCount++;
                        console.log("Mince sebrána! Celkem:", this.coinCount);
                    }
                }

                if (this.fuel > 0) {
                    const fuelBody = bodyA.label === "fuel" ? bodyA : bodyB;
                
                    const fuelSprite = this.fuelPickups.find(f => f.body === fuelBody); // ⚠️ může být undefined
                
                    if (fuelSprite && !fuelSprite.collected) {
                        fuelSprite.collected = true;
                        fuelSprite.destroy();
                        this.fuel = Math.min(this.fuel + 30, this.maxFuel);
                        console.log("Benzín sebrán! Stav:", this.fuel);
                    }
                }
            }
        });

        this.matter.world.on("collisionend", (event) => {
            for (let pair of event.pairs) {
                const bodyA = pair.bodyA;
                const bodyB = pair.bodyB;
        
                // Střecha přestala být v kontaktu s terénem
                if ((bodyA.label === "roof" && bodyB.label === "terrain") || (bodyB.label === "roof" && bodyA.label === "terrain")) {
                    this.roofContacts = Math.max(0, this.roofContacts - 1); // Ochrana proti záporným číslům
                }
            }
        });
        
    }

    update() {
        // Stabilizace rotace
        const stabilizerForce = 0.02;
        this.matter.body.applyForce(this.body, this.body.position, { x: -this.body.angularVelocity * stabilizerForce, y: 0 });
    
        // Update wheel heights according to terrain (based on X position)
        const wheelHeight = this.getTerrainHeightAt(this.rearWheel.x);
        this.rearWheel.y = wheelHeight;
        this.frontWheel.y = wheelHeight;
    
        // Move the car based on keyboard input (A for left, D for right)
        let forceStrength = 0.01; // Default force for movement
    
        // Get the current speed of the car
        const currentSpeed = Math.sqrt(this.body.velocity.x * this.body.velocity.x + this.body.velocity.y * this.body.velocity.y);
    
        // Limit the force applied based on current speed (reduce force when moving fast)
        if (currentSpeed > 10) {
            forceStrength = 0.005;
        }
    
        // Only apply force and scroll terrain if the car is on the ground
        if (this.isOnGround()) {
            if (this.keyD.isDown) {
                // Move right
                this.matter.body.applyForce(this.rearWheel, this.rearWheel.position, { x: forceStrength, y: 0 });
                this.matter.body.applyForce(this.frontWheel, this.frontWheel.position, { x: forceStrength, y: 0 });
                this.scrollTerrain(-2); // Scroll terrain left
            }
    
            if (this.keyA.isDown) {
                // Move left
                this.matter.body.applyForce(this.rearWheel, this.rearWheel.position, { x: -forceStrength, y: 0 });
                this.matter.body.applyForce(this.frontWheel, this.frontWheel.position, { x: -forceStrength, y: 0 });
                this.scrollTerrain(2); // Scroll terrain right
            }
        }
        
    
        // Update car sprite position based on car body
        this.carSprite.x = this.body.position.x;
        this.carSprite.y = this.body.position.y+7;
    
        // Rotate the car sprite based on the car body angle (natural rotation)
        this.carSprite.rotation = this.body.angle;
    
        // Apply rotation to wheels based on car's movement (both front and rear wheels)
        this.frontWheel.rotation += this.body.angularVelocity; // Rotate front wheel
        this.rearWheel.rotation += this.body.angularVelocity; // Rotate rear wheel
    
        // Make the camera follow the car horizontally (smooth scroll)
        this.cameras.main.scrollX = this.body.position.x - game.config.width / 8;
        
        // Přesnější kontrola převrácení
        if (this.roofContacts > 0 && Math.abs(this.body.angle) > Math.PI / 3) {
            this.endGame();
        }

        this.coinText.setText('Mince: ' + this.coinCount);
        this.roofTouchingGround = false;

        // Odečítání benzínu každých 100 ms
        if (this.time.now - this.lastFuelDecreaseTime > 100) {
            if (this.keyA.isDown || this.keyD.isDown) {
                this.fuel -= this.fuelConsumptionRate * 2; // při pohybu rychleji
            } else {
                this.fuel -= this.fuelConsumptionRate; // i když stojíš, pomalu ubývá
            }
            this.lastFuelDecreaseTime = this.time.now;
        }

        // Game over pokud benzín dojde
        if (this.fuel <= 0) {
            this.fuel = 0;
            console.log("Benzín došel!");
            this.endGame();
        }

        this.fuelText.setText('Benzín: ' + Math.floor(this.fuel));
        this.updateFuelBar();

        const lastPointX = this.terrainPoints[this.terrainPoints.length - 1].x;
        if (this.body.position.x >= lastPointX) {
            this.endGame('victory');
        }





        //debug
        const angleDeg = Phaser.Math.RadToDeg(this.body.angle);
        const roofPart = this.body.parts.find(p => p.label === "roof");
        const roofY = roofPart.position.y;
        const frontWheelY = this.frontWheel.position.y;
        const rearWheelY = this.rearWheel.position.y;
        const roofBelowWheels = roofY > Math.max(frontWheelY, rearWheelY);

        console.log("Úhel karoserie:", angleDeg.toFixed(2));
        console.log("Pozice střechy Y:", roofY.toFixed(2));
        console.log("Kolo přední Y:", frontWheelY.toFixed(2));
        console.log("Kolo zadní Y:", rearWheelY.toFixed(2));
        console.log("Střecha pod koly?", roofBelowWheels);

        if (Math.abs(angleDeg) > 120 && roofBelowWheels) {
            console.log("Game over podmínky splněny");
            this.endGame();
        }





    }

    endGame(reason = 'gameover') {
        if (this.isGameOver) return;
        this.isGameOver = true;
    
        this.matter.world.enabled = false;
    
        const centerX = this.scale.width / 2;
        const centerY = this.scale.height / 2;
    
        // Poloprůhledné pozadí
        this.add.rectangle(centerX, centerY, this.scale.width, this.scale.height, 0x000000, 0.6).setScrollFactor(0);
    
        // Text podle důvodu
        const title = reason === 'victory' ? '🎉 VICTORY!' : '💀 GAME OVER';
        const titleColor = reason === 'victory' ? '#00ff00' : '#ff0000';
    
        this.add.text(centerX, centerY - 60, title, {
            fontSize: '48px',
            fill: titleColor,
            fontStyle: 'bold'
        }).setOrigin(0.5).setScrollFactor(0);
    
        this.add.text(centerX, centerY - 10, `Sebráno mincí: ${this.coinCount}`, {
            fontSize: '24px',
            fill: '#ffffff'
        }).setOrigin(0.5).setScrollFactor(0);
    
        const btn = this.add.text(centerX, centerY + 40, '🔁 Pokračovat', {
            fontSize: '28px',
            backgroundColor: '#ffffff',
            color: '#000000',
            padding: { x: 12, y: 6 }
        }).setOrigin(0.5).setInteractive().setScrollFactor(0);
    
        btn.on('pointerdown', () => {
            this.saveScore(this.coinCount);
            this.scene.restart();
        });
    
        const lastScores = this.getLastScores();
        const scoreText = 'Posledních 5 jízd:\n' + lastScores.map((s, i) => `${i + 1}. ${s} mincí`).join('\n');
    
        this.add.text(centerX, centerY + 100, scoreText, {
            fontSize: '18px',
            fill: '#dddddd',
            align: 'center'
        }).setOrigin(0.5).setScrollFactor(0);
    }
    
    
    
    saveScore(score) {
        let scores = JSON.parse(localStorage.getItem('rideScores') || '[]');
        scores.unshift(score); // přidat na začátek
        scores = scores.slice(0, 5); // udržet jen 5 posledních
        localStorage.setItem('rideScores', JSON.stringify(scores));
    }
    
    getLastScores() {
        return JSON.parse(localStorage.getItem('rideScores') || '[]');
    }
    
    
    
    // Method to check if the car is on the ground (if at least one wheel is touching the ground)
    isOnGround() {
        const groundThreshold = 50; // Adjust this value based on your game
        return this.rearWheel.y >= this.getTerrainHeightAt(this.rearWheel.x) - groundThreshold ||
               this.frontWheel.y >= this.getTerrainHeightAt(this.frontWheel.x) - groundThreshold;
    }
    

    // Apply extra gravity when the car is in the air
    applyExtraGravity() {
        const extraGravity = 0.15;  // Adjust the amount of extra gravity
        this.body.force.y += extraGravity; // Increase the downward force when in the air
    }

    limitCarSpeed() {
        const maxSpeed = 0.005;  // Define the maximum speed
        const currentSpeed = Math.sqrt(this.body.velocity.x * this.body.velocity.x + this.body.velocity.y * this.body.velocity.y);
    
        // If the car's current speed exceeds the maximum speed, reduce the speed
        if (currentSpeed > maxSpeed) {
            const scale = maxSpeed / currentSpeed;
            this.body.velocity.x *= scale;
            this.body.velocity.y *= scale;
        }
    }

    getTerrainHeightAt(x) {
        // This function finds the terrain height at a specific X position
        let closestPoint = this.terrainPoints[0];
        for (let p of this.terrainPoints) {
            if (Math.abs(p.x - x) < Math.abs(closestPoint.x - x)) {
                closestPoint = p;
            }
        }
        return closestPoint.y;
    }

    scrollTerrain(deltaX) {
        // Posuň body terénu
        for (let p of this.terrainPoints) p.x += deltaX;
    
        // Posuň fyzické segmenty
        for (let segment of this.terrainSegments) {
            this.matter.body.translate(segment, { x: deltaX, y: 0 });
        }
    
        // Posuň grafiku terénu (celou graphics)
        if (this.terrainGraphics) {
            this.terrainGraphics.x += deltaX;
        }
    
        // Posuň mince
        for (let coin of this.coins) {
            if (!coin.collected) {
                coin.x += deltaX;
            }
        }

        for (let fuel of this.fuelPickups) {
            if (!fuel.collected) {
                fuel.x += deltaX;
            }
        }
        
    }

    generateTerrainShape() {
        // Remove previous terrain segments
        if (this.terrainSegments) {
            for (let s of this.terrainSegments) {
                this.matter.world.remove(s);
            }
        }
        this.terrainSegments = [];

        // Draw terrain graphics
        if (this.terrainGraphics) this.terrainGraphics.destroy();
        this.terrainGraphics = this.add.graphics();
        this.terrainGraphics.fillStyle(0x228b22, 1);
        this.terrainGraphics.beginPath();
        this.terrainGraphics.moveTo(this.terrainPoints[0].x, this.terrainPoints[0].y);
        for (let p of this.terrainPoints) this.terrainGraphics.lineTo(p.x, p.y);
        this.terrainGraphics.lineTo(this.terrainPoints[this.terrainPoints.length - 1].x, 600);
        this.terrainGraphics.lineTo(this.terrainPoints[0].x, 600);
        this.terrainGraphics.closePath();
        this.terrainGraphics.fillPath();

        for (let i = 0; i < this.terrainPoints.length - 1; i++) {
            const p1 = this.terrainPoints[i];
            const p2 = this.terrainPoints[i + 1];

            const segment = this.matter.add.rectangle(
                (p1.x + p2.x) / 2,
                (p1.y + p2.y) / 2,
                Phaser.Math.Distance.Between(p1.x, p1.y, p2.x, p2.y),
                20,
                {
                    isStatic: true,
                    angle: Phaser.Math.Angle.Between(p1.x, p1.y, p2.x, p2.y)
                }
            );

            this.terrainSegments.push(segment);
            

            // Spawn mincí jen každých 5 segmentů
            if (!this.coinsGenerated && i % 21 === 0) {
                const midX = (p1.x + p2.x) / 2;
                const terrainY = this.getTerrainHeightAt(midX);
                const coinY = terrainY - 80; // nastav výšku mincí nad terénem

                const coin = this.matter.add.image(midX, coinY, 'coin', null, {
                    isSensor: true,
                    isStatic: true,
                    label: "coin"
                }).setScale(0.05);

                coin.collected = false;
                this.coins.push(coin);
            }

            // Benzín každých 100 segmentů
            if (i % 100 === 0) {
                const midX = (p1.x + p2.x) / 2;
                const terrainY = this.getTerrainHeightAt(midX);
                const fuelY = terrainY - 100;

                const fuel = this.matter.add.image(midX, fuelY, 'fuel', null, {
                    isSensor: true,
                    isStatic: true,
                    label: "fuel"
                }).setScale(0.05);

                fuel.collected = false;
                this.fuelPickups.push(fuel);
            }
            
        }
        this.coinsGenerated = true;
    }
    updateFuelBar() {
        const barWidth = 200;
        const barHeight = 16;
        const x = 16;
        const y = 40;
    
        const fuelRatio = Phaser.Math.Clamp(this.fuel / this.maxFuel, 0, 1);
    
        // Barva podle úrovně paliva
        let color = 0x00ff00; // zelená
        if (fuelRatio < 0.5) color = 0xffff00; // žlutá
        if (fuelRatio < 0.25) color = 0xff0000; // červená
    
        // Pozadí
        this.fuelBarBg.clear();
        this.fuelBarBg.fillStyle(0x000000, 1);
        this.fuelBarBg.fillRect(x - 2, y - 2, barWidth + 4, barHeight + 4);
    
        // Aktuální stav benzínu
        this.fuelBar.clear();
        this.fuelBar.fillStyle(color, 1);
        this.fuelBar.fillRect(x, y, barWidth * fuelRatio, barHeight);
    }
    
}

const config = {
    type: Phaser.AUTO,
    width: 800,
    height: 600,
    backgroundColor: "#87ceeb",
    physics: {
        default: "matter",
        matter: {
            gravity: { y: 0.8 },
            debug: false
        }
    },
    scene: MainScene
};

const game = new Phaser.Game(config);
