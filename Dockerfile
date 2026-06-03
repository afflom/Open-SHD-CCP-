# Use official Node.js light image
FROM node:20-slim

# Create and change to the app directory
WORKDIR /usr/src/app

# Copy application files
# Note: In a real project, we'd use package.json for dependencies
COPY shdccp.js shdccp_gui.js ./
COPY index.html v2_hybrid_codec.html v2_container_gui.html ./

# The GUI server listens on port 8787 by default
# Cloud Run expects the app to listen on the port defined by the PORT env var
ENV SHDCCP_GUI_PORT=8080
EXPOSE 8080

# Start the application
CMD [ "node", "shdccp_gui.js", "8080" ]
