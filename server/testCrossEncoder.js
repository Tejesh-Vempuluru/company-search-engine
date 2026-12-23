
const { performance } = require('node:perf_hooks');

const MODEL_NAME = 'Xenova/ms-marco-MiniLM-L-6-v2';

async function main() {
  console.log('===== CROSS-ENCODER COMPATIBILITY TEST =====');

  const {
    AutoTokenizer,
    AutoModelForSequenceClassification
  } = await import('@xenova/transformers');

  console.log('\nLoading model:', MODEL_NAME);

  const loadStart = performance.now();

  const tokenizer = await AutoTokenizer.from_pretrained(
    MODEL_NAME
  );

  const model =
    await AutoModelForSequenceClassification.from_pretrained(
      MODEL_NAME,
      { quantized: true }
    );

  const loadTime = performance.now() - loadStart;

  console.log('Model loaded successfully.');
  console.log(`Model loading time: ${(loadTime / 1000).toFixed(2)} seconds`);

  const query = 'How can I prevent dangling pointers in C++?';

  const passages = [
    {
      id: 1,
      text: 'A dangling pointer is a pointer that refers to memory that has already been deallocated.'
    },
    {
      id: 2,
      text: 'To prevent dangling pointers in C++, use smart pointers, avoid accessing freed memory, and set raw pointers to nullptr after deletion when appropriate.'
    },
    {
      id: 3,
      text: 'Dynamic memory allocation in C++ is performed using new and delete operators.'
    },
    {
      id: 4,
      text: 'A stack follows the Last In First Out principle.'
    },
    {
      id: 5,
      text: 'Penguins survive in Antarctica because of their thick feathers and insulating body fat.'
    }
  ];

  console.log('\nQuery:', query);

  const results = [];

  for (const passage of passages) {
    const start = performance.now();

    const inputs = tokenizer(query, {
      text_pair: passage.text,
      padding: true,
      truncation: true,
      max_length: 512
    });

    const output = await model(inputs);

    const logits = Array.from(output.logits.data);

    if (
      logits.length !== 1 ||
      !Number.isFinite(logits[0])
    ) {
      throw new Error(
        'Unexpected model output: ' + JSON.stringify(logits)
      );
    }

    const score = logits[0];

    const elapsed = performance.now() - start;

    results.push({
      id: passage.id,
      text: passage.text,
      score,
      latency: elapsed
    });
  }

  results.sort((a, b) => b.score - a.score);

  console.log('\n===== RERANKED RESULTS =====');

  console.table(
    results.map((result, index) => ({
      rank: index + 1,
      passage_id: result.id,
      score: result.score.toFixed(6),
      latency_ms: result.latency.toFixed(2)
    }))
  );

  for (const result of results) {
    console.log(`\nPassage ${result.id}:`);
    console.log(result.text);
    console.log('Score:', result.score.toFixed(6));
  }

  const averageLatency =
    results.reduce((sum, r) => sum + r.latency, 0) /
    results.length;

  const memory = process.memoryUsage();

  console.log('\n===== PERFORMANCE SUMMARY =====');

  console.log(
    `Average inference latency: ${averageLatency.toFixed(2)} ms`
  );

  console.log(
    `Process memory (RSS): ${(memory.rss / 1024 / 1024).toFixed(2)} MB`
  );

  console.log('\n===== TEST SUMMARY =====');
  console.log('Model loading: PASSED');
  console.log('Pair tokenization and inference: PASSED');
  console.log('Score validation: PASSED');

  console.log(
    'Expected best passage:',
    2
  );

  console.log(
    'Actual best passage:',
    results[0].id
  );

  console.log(
    'Sample ranking check:',
    results[0].id === 2 ? 'PASSED' : 'NEEDS REVIEW'
  );
}

main().catch(error => {
  console.error('\nCross-Encoder test failed:');
  console.error(error);
  process.exitCode = 1;
});
