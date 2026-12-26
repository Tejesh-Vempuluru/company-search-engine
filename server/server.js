const express = require('express');
const cors = require('cors');
const askRoutes = require('./routes/ask');

const uploadRouter = require('./routes/upload');
const documentsRouter = require('./routes/documents');
const searchRouter = require('./routes/search');

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors());
app.use(express.json());

app.get('/health', (req, res) => {
  res.send('OK');
});

app.use('/api', uploadRouter);
app.use('/api', documentsRouter);
app.use('/api', searchRouter);
app.use('/api', askRoutes);

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});