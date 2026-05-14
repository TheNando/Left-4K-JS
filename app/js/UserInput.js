class UserInput {
  constructor() {
    this.k = {};
    this.mouseEvent = { x: 0, y: 0 };
    this.triggerPressed = false;
  }

  isTriggerPressed() {
    return this.triggerPressed;
  }

  setTriggerPressed(isTriggerPressed) {
    this.triggerPressed = isTriggerPressed;
  }

  handleKeyboardInput(movement) {
    // Move the player according to keyboard state.
    if (this.k.KeyA) movement.x -= 1;
    if (this.k.KeyD) movement.x += 1;
    if (this.k.KeyW) movement.y -= 1;
    if (this.k.KeyS) movement.y += 1;
  }

  isReloadPressed() {
    return this.k.KeyR;
  }

  setIsPressed(keyCode, isPressed) {
    this.k[keyCode] = isPressed;
  }
}

export default UserInput;
