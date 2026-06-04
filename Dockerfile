# Use official Node.js light image (>=20 required by the UOR addressing layer)
FROM node:20-slim

# Create and change to the app directory
WORKDIR /usr/src/app

# Install production dependencies first (better layer caching).
# This pulls in @uor-foundation/uor-addr, which the protocol layer requires.
COPY package.json ./
RUN npm install --omit=dev --no-audit --no-fund

# Copy the protocol engine (shdccp.js requires ./uor.js) and the web interfaces.
COPY 01_protocol/ ./01_protocol/
COPY 02_codec/ ./02_codec/
COPY 04_interface/ ./04_interface/

# The GUI server defaults to SHDCCP_GUI_PORT; Cloud Run injects PORT, so bind 8080.
ENV SHDCCP_GUI_PORT=8080
EXPOSE 8080

# Start the GUI server (serves the dashboard at / and the CLI-backed API at /api/*).
CMD [ "node", "01_protocol/shdccp_gui.js", "8080" ]
