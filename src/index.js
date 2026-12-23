export default {
  async fetch(request) {
    const url = new URL(request.url);
    if (url.pathname === '/api/hello') {
      return Response.json({ message: 'Backend chạy rồi!' });
    }
    return new Response('Not found', { status: 404 });
  }
};