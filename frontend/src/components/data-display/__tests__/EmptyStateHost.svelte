<script lang="ts">
	import EmptyState from '../EmptyState.svelte';
</script>

<EmptyState title="空">
	{#snippet extra()}
		{#if false}
			<span data-test-extra>价值点</span>
		{/if}
	{/snippet}
	{#snippet action()}
		{#if false}
			<button type="button" data-test-action>重试</button>
		{/if}
	{/snippet}
</EmptyState>
