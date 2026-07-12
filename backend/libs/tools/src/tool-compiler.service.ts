import { Injectable } from '@nestjs/common';
import { tool as defineAiTool, type Tool as AiTool } from 'ai';
import { buildZodFromInputFields } from './input-schema';
import {
  ToolExecutorService,
  type ExecutableTool,
} from './http-executor.service';

export interface CompileToolInput {
  tool: ExecutableTool;
  /** Called lazily at execute time so secrets stay encrypted until needed. */
  getSecrets: () => Promise<Record<string, string>>;
}

export interface CompiledTool {
  /** Machine name the model addresses the tool by. */
  name: string;
  aiTool: AiTool<Record<string, unknown>, unknown>;
}

/**
 * Compiles a stored tool definition into an AI SDK tool. Execution errors are
 * returned as `{ error }` payloads (never thrown) so the model can react to a
 * failed call instead of crashing the response stream.
 */
@Injectable()
export class ToolCompilerService {
  constructor(private readonly executor: ToolExecutorService) {}

  compile({ tool, getSecrets }: CompileToolInput): CompiledTool {
    const inputSchema = buildZodFromInputFields(tool.inputFields);
    const aiTool = defineAiTool({
      description: tool.description,
      inputSchema,
      execute: async (args): Promise<unknown> => {
        try {
          const secrets = await getSecrets();
          const result = await this.executor.execute({
            tool,
            args: args as Record<string, unknown>,
            secrets,
          });
          return result.mappedResult ?? result.rawBody;
        } catch (error) {
          return {
            error: error instanceof Error ? error.message : String(error),
          };
        }
      },
    }) as AiTool<Record<string, unknown>, unknown>;
    return { name: tool.name, aiTool };
  }
}
