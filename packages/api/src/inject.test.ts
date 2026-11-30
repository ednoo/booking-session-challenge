import { Controller, Get, Injectable, Module } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { expect, test } from "vitest";

@Injectable()
class Greeter {
  hello(): string {
    return "hi";
  }
}

@Controller()
class GreetController {
  constructor(private readonly greeter: Greeter) {}
  @Get()
  get(): string {
    return this.greeter.hello();
  }
}

@Module({ controllers: [GreetController], providers: [Greeter] })
class GreetModule {}

// Guards the test transformer: constructor injection needs emitted decorator metadata.
test("constructor injection resolves under the test transformer", async () => {
  const moduleRef = await Test.createTestingModule({ imports: [GreetModule] }).compile();
  expect(moduleRef.get(GreetController).get()).toBe("hi");
});
