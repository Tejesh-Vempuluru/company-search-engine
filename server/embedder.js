let embedderPromise;

function getEmbedder() {
  if (!embedderPromise) {
    // @xenova/transformers is ESM-only; dynamic import() works from CommonJS.
    embedderPromise = import('@xenova/transformers').then(({ pipeline }) =>
      pipeline('feature-extraction', 'Xenova/all-MiniLM-L6-v2')
    );
  }
  return embedderPromise;
}

async function embed(text) {
  const model = await getEmbedder();
  const output = await model(text, { pooling: 'mean', normalize: true });
  return Array.from(output.data);
}

module.exports = { embed };