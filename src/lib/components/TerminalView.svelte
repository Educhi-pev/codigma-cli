<script>
  import { attachTerm, fitTerm, focusTerm, setTermVisible } from '../termManager.js';

  let { sessionId, visible = false, focused = false } = $props();

  let el;
  let raf = 0;

  const refit = () => {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => fitTerm(sessionId));
  };

  $effect(() => {
    attachTerm(sessionId, el);
    const ro = new ResizeObserver(refit);
    ro.observe(el);
    return () => {
      ro.disconnect();
      cancelAnimationFrame(raf);
    };
  });

  // antes de ajustar el tamaño: la celda no mide lo mismo con los dos renderers
  $effect(() => {
    setTermVisible(sessionId, visible);
    return () => setTermVisible(sessionId, false);
  });

  $effect(() => {
    if (visible) {
      refit();
      // se vuelve a mirar en el siguiente fotograma: si el foco ya pasó a otro panel, pedirlo
      // aquí lo activaría de nuevo y los dos se lo quitarían sin parar
      if (focused) requestAnimationFrame(() => visible && focused && focusTerm(sessionId));
    }
  });
</script>

<div class="term" bind:this={el}></div>

<style>
  .term {
    position: absolute;
    inset: 0;
  }
</style>
