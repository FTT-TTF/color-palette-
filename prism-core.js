(() => {
  const stage = document.querySelector('.prism-stage');
  const canvas = stage?.querySelector('canvas');
  if (!canvas || window.location.protocol === 'file:') return;

  let currentColors = ['#ff6b35', '#2ec4b6', '#ff9a6c'];
  let updatePalette = () => {};
  window.ChromaPrism = {
    setColors(colors) {
      if (!colors.length) return;
      currentColors = [...colors];
      updatePalette(currentColors);
    },
  };

  let leavingPrism = false;
  let stageVisible = true;
  let visibilityObserver;
  let continueMount;

  function resumePrism() {
    leavingPrism = false;
    if (!stageVisible) return;
    visibilityObserver?.disconnect();
    visibilityObserver = undefined;
    continueMount?.();
    continueMount = undefined;
  }

  document.addEventListener('click', (event) => {
    if (stage.classList.contains('is-rendered') || event.defaultPrevented ||
        event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    const target = event.target;
    if (target.closest?.('[data-target="harmonize"], [data-target="cinematic"], [data-bead="harmonize"], [data-bead="cinematic"]')) {
      // Keep the static hero while an early section jump scrolls it out of view.
      leavingPrism = true;
      if (!visibilityObserver) {
        visibilityObserver = new IntersectionObserver(([entry]) => {
          stageVisible = entry.isIntersecting;
          if (!stageVisible || !leavingPrism) resumePrism();
        });
        visibilityObserver.observe(stage);
      }
    } else if (visibilityObserver && target.closest?.('.prism-stage, a[href="#studio"]')) {
      resumePrism();
    }
  });

  import('./prism-renderer.js')
    .then(async ({ mountPrism }) => {
      if (leavingPrism || !stageVisible) {
        await new Promise(resolve => { continueMount = resolve; });
      }
      updatePalette = await mountPrism(stage, canvas, currentColors, () => !leavingPrism);
      updatePalette(currentColors, true);
    })
    .catch(() => { stage.dataset.prismModel = 'static'; });
})();

