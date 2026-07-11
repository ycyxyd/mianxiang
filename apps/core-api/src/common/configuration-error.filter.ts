import { ArgumentsHost, Catch, ExceptionFilter } from "@nestjs/common";
import type { Response } from "express";
import { ConfigurationRequiredError } from "@mianxiang/config";
import type { ConfigurationErrorResponse } from "@mianxiang/schema";

/**
 * Maps ConfigurationRequiredError to the API's structured
 * configuration_required response (503) so clients can render the explicit
 * "feature unavailable — configuration needed" state instead of a generic
 * error — the project-wide alternative to faking success.
 */
@Catch(ConfigurationRequiredError)
export class ConfigurationErrorFilter implements ExceptionFilter {
  catch(exception: ConfigurationRequiredError, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<Response>();
    const body: ConfigurationErrorResponse = {
      error: "configuration_required",
      provider: exception.provider,
      message: exception.guidance,
    };
    response.status(503).json(body);
  }
}
