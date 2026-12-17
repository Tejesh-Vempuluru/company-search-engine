const MAX_INPUT_TOKENS = 256;

let embedderPromise;

function getEmbedder() {
  if (!embedderPromise) {
    embedderPromise = import('@xenova/transformers')
      .then(({ pipeline }) =>
        pipeline(
          'feature-extraction',
          'Xenova/all-MiniLM-L6-v2'
        )
      )
      .catch(error => {
        embedderPromise = null;
        throw error;
      });
  }

  return embedderPromise;
}

async function countTokens(text) {
  const model = await getEmbedder();

  const encoded = model.tokenizer(text, {
    truncation: false,
    padding: false,
    add_special_tokens: true
  });

  return encoded.input_ids.data.length;
}

async function embed(text) {
  const model = await getEmbedder();

  const output = await model(text, {
    pooling: 'mean',
    normalize: true
  });

  return Array.from(output.data);
}

module.exports = {
  embed,
  countTokens,
  MAX_INPUT_TOKENS
};