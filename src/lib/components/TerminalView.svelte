<script>
  import { attachTerm, fitTerm, focusTerm } from '../termManager.js';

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

  $effect(() => {
    if (visible) {
      refit();
      if (focused) requestAnimationFrame(() => focusTerm(sessionId));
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
