import { Controller, Get } from "@nestjs/common";
import type { Health } from "@challenge/shared";

@Controller("health")
export class HealthController {
  @Get()
  get(): Health {
    return { status: "ok" };
  }
}
