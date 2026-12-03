import { describe, it, expect } from "vitest";
import { MongoDBContainer } from "@testcontainers/mongodb";
import {
  createMongooseConnection,
  shutdownMongoose,
  healthCheckMongoose,
  inspectMongooseSchema,
  transactionMongoose,
} from "../src/index.js";

const RUN = process.env["RUN_CONTAINER_TESTS"] !== "false";
const IMAGE = process.env["MONGO_TEST_IMAGE"] ?? "public.ecr.aws/docker/library/mongo:8";

describe.runIf(RUN)("Mongoose + MongoDB (Testcontainers)", () => {
  it("connection lifecycle + CRUD + schema inspection + shutdown", async () => {
    const container = await new MongoDBContainer(IMAGE).start();
    try {
      const url = `mongodb://127.0.0.1:${container.getMappedPort(27017)}/?directConnection=true`;
      const conn = await createMongooseConnection({ url, database: "test" });
      try {
        expect(await healthCheckMongoose(conn)).toBe(true);
        const db = conn.client.db;
        if (!db) throw new Error("no db");
        const collection = db.collection("users");
        await collection.insertOne({ name: "Ada", email: "ada@example.com" });
        const found = await collection.findOne({ email: "ada@example.com" });
        expect(found?.["name"]).toBe("Ada");
        await collection.updateOne({ email: "ada@example.com" }, { $set: { name: "Ada L" } });
        expect((await collection.findOne({ email: "ada@example.com" }))?.["name"]).toBe("Ada L");
        await collection.deleteOne({ email: "ada@example.com" });
        expect(await collection.countDocuments()).toBe(0);
        const schema = await inspectMongooseSchema(conn);
        expect(Array.isArray(schema.tables)).toBe(true);
      } finally {
        await shutdownMongoose(conn);
      }
    } finally {
      await container.stop();
    }
  }, 180_000);

  it("MongoDB transaction (replica set)", async () => {
    const container = await new MongoDBContainer(IMAGE).start();
    try {
      const conn = await createMongooseConnection({
        url: `mongodb://127.0.0.1:${container.getMappedPort(27017)}/?replicaSet=rs0&directConnection=true`,
        database: "test",
      });
      try {
        const db = conn.client.db;
        if (!db) throw new Error("no db");
        const collection = db.collection("users");
        await transactionMongoose(conn, async (_tx, session) => {
          await collection.insertOne({ name: "X" }, { session });
        });
        expect(await collection.countDocuments()).toBe(1);
      } finally {
        await shutdownMongoose(conn);
      }
    } finally {
      await container.stop();
    }
  }, 180_000);
});
