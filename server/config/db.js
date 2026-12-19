const mongoose = require('mongoose');

async function connectDB(uri) {
  if (!uri) throw new Error('MONGO_URI is not set. Copy server/.env.example to server/.env and fill it in.');
  mongoose.set('strictQuery', true);
  await mongoose.connect(uri);
  // Make sure indexes (including the "no duplicate active incident" index) exist.
  await Promise.all(Object.values(mongoose.models).map((m) => m.init()));
  return mongoose.connection;
}

module.exports = connectDB;
