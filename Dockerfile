FROM python:3.12-slim
WORKDIR /app
# Only used when ANTHROPIC_API_KEY is set; the app runs without a key.
RUN pip install --no-cache-dir anthropic
COPY server.py .
COPY public ./public
EXPOSE 3000
CMD ["python", "server.py"]
