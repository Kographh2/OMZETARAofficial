import type { FastifyReply, FastifyRequest } from "fastify";

function meta(request: FastifyRequest) {
  return {
    request_id: request.id,
    timestamp: new Date().toISOString(),
  };
}

export function sendData(
  reply: FastifyReply,
  request: FastifyRequest,
  data: unknown,
  status = 200,
) {
  return reply.status(status).send({ success: true, data, meta: meta(request) });
}

export function sendNoContent(reply: FastifyReply, request: FastifyRequest) {
  return reply.status(204).send();
}

export function sendError(
  reply: FastifyReply,
  request: FastifyRequest,
  code: string,
  message: string,
  status: number,
  details?: unknown,
) {
  return reply.status(status).send({
    success: false,
    error: { code, message, ...(details ? { details } : {}) },
    meta: meta(request),
  });
}
