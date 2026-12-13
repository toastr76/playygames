function haptic(ms) {
  try {
    if (navigator.vibrate) navigator.vibrate(ms || 15);
  } catch (e) {
    /* Vibration nicht verfügbar */
  }
}

export { haptic };
