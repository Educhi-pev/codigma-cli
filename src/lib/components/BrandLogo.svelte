<script>
  import logo from '../../assets/logo.png';

  let { size = 24, name = false } = $props();
</script>

<div class="brand" data-tauri-drag-region>
  <img src={logo} alt={name ? '' : 'Codigma CLI'} width={size} height={size} draggable="false" data-tauri-drag-region />
  {#if name}<span data-tauri-drag-region>Codigma CLI</span>{/if}
</div>

<style>
  .brand {
    display: flex;
    align-items: center;
    gap: 11px;
    flex-shrink: 0;
  }

  span {
    font-size: 17px;
    font-weight: 650;
    letter-spacing: -0.2px;
    color: var(--text);
    white-space: nowrap;
  }
</style>
