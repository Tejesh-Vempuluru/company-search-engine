const { embed } = require('./embedder');

(async () => {
  const output = await embed('hello world');
  console.log('Embedding length:', output.length); // should print 384
  console.log('First 5 values:', output.slice(0, 5));
})();