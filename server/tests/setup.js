import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import { Incident } from '../src/models/Incident.js';
import { Service } from '../src/models/Service.js';

let mongoServer;

export async function setupTestDB() {
  process.env.NODE_ENV = 'test';
  mongoServer = await MongoMemoryServer.create();
  const uri = mongoServer.getUri();
  await mongoose.connect(uri);
  await Promise.all([Service.init(), Incident.init()]);
}

export async function clearTestDB() {
  const collections = mongoose.connection.collections;
  for (const key of Object.keys(collections)) {
    await collections[key].deleteMany({});
  }
}

export async function teardownTestDB() {
  await mongoose.disconnect();
  if (mongoServer) {
    await mongoServer.stop();
  }
}
