<script>
  import { onMount, onDestroy } from 'svelte';
  import { createTerm, fitTerm, focusTerm, disposeTerm } from '../termManager.js';

  let { sessionId, visible = false } = $props();

  let el;

  onMount(() => {
    createTerm(sessionId, el);
    const ro = new ResizeObserver(() => {
      if (visible) fitTerm(sessionId);
    });
    ro.observe(el);
    return () => ro.disconnect();
  });

  onDestroy(() => disposeTerm(sessionId));

  $effect(() => {
    if (visible && el) {
      requestAnimationFrame(() => {
        fitTerm(sessionId);
        focusTerm(sessionId);
      });
    }
  });
</script>

<div class="term" class:visible bind:this={el}></div>

<style>
  .term {
    position: absolute;
    inset: 0;
    display: none;
    padding: 6px 4px 6px 8px;
  }

  .term.visible {
    display: block;
  }

  .term :global(.xterm) {
    height: 100%;
  }
</style>
