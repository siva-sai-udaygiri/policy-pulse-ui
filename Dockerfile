FROM node:22-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run lint && npm test && npm run build

FROM nginx:1.30.5-alpine3.24
# Apply Alpine's security updates released after the upstream image was built.
RUN apk upgrade --no-cache
ENV POLICY_UPSTREAM=policy-api:8080 \
    BILLING_UPSTREAM=billing-service:8081 \
    CUSTOMER_UPSTREAM=customer-service:8082 \
    NOTIFICATION_UPSTREAM=notification-service:8083
COPY nginx/default.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s CMD wget -q -O /dev/null http://127.0.0.1/healthz || exit 1
