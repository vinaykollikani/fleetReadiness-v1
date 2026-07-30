# Fleet Readiness Platform - Technology Stack

**Version**: 1.0  
**Status**: Finalized  
**Last Updated**: July 2026  

---

## 1. TECHNOLOGY CHOICES SUMMARY

| Layer | Technology | Version | Rationale | Alternatives |
|-------|-----------|---------|-----------|--------------|
| **Backend Runtime** | Node.js | 18+ | JavaScript everywhere; async I/O; concurrent handling | Python FastAPI, Go, Java |
| **Backend Framework** | Express.js | 4.x | Lightweight, mature, middleware-focused | Fastify, Koa, NestJS |
| **Language** | TypeScript | 5.x | Type safety; catches bugs at compile time | JavaScript (loose types) |
| **Primary Database** | PostgreSQL | 14+ | ACID transactions; JSON support; multi-tenant; proven at scale | MySQL, MongoDB, Cockroach |
| **Cache** | Redis | 7.x | Session management; work queue; dashboard caching | Memcached, In-memory |
| **Search** | PostgreSQL FTS (Phase 1) | Built-in | MVP simplicity; Elasticsearch Phase 2 | Elasticsearch, Solr, MeiliSearch |
| **Message Queue** | RabbitMQ | 3.x | Event-driven architecture; job queue; reliable delivery | Kafka, Bull (Redis-based) |
| **Object Storage** | S3-compatible | AWS S3 or MinIO | Immutable audit backups; document storage | Google Cloud Storage, Azure Blob |
| **Web Frontend** | React | 18.x | Component-based; hooks; mature ecosystem | Vue, Svelte, Angular |
| **Web Framework** | Next.js | 13+ | SSR, SSG, API routes, TypeScript support | Remix, Gatsby, SPA (create-react-app) |
| **Web Styling** | Tailwind CSS | 3.x | Utility-first; rapid development; small bundle | Material-UI, Bootstrap, Styled-components |
| **Web State** | TanStack Query | 4.x | Server state management; caching; sync | Redux Toolkit, Zustand, Recoil |
| **Mobile Runtime** | React Native | 0.72+ | Code reuse (~70% React web); cross-platform | Flutter, native iOS/Android, Cordova |
| **Mobile Build** | Expo | Latest | Managed service; OTA updates; easy testing | Bare React Native, Capacitor |
| **Mobile Storage** | WatermelonDB | Latest | Local-first; CRDT-ready; offline-first | Realm, SQLite, AsyncStorage |
| **Mobile Navigation** | React Navigation | 6.x | Mature, community-standard for React Native | Koa, Native Navigation, Wix |
| **Testing (Backend)** | Jest + Supertest | Latest | Unit + API testing; mocking; coverage | Mocha + Chai, Vitest, Jasmine |
| **Testing (Frontend)** | Jest + React Testing Library | Latest | Component testing; avoid implementation details | Enzyme, Cypress (E2E) |
| **E2E Testing** | Cypress | 13.x | Developer experience; good debugging; fast | Playwright, Selenium, Nightwatch |
| **Container** | Docker | Latest | Standardized environment; CI/CD friendly | Singularity, Podman |
| **Orchestration** | Kubernetes | 1.27+ | Multi-tenant isolation; auto-scaling; HA | Docker Swarm, Nomad, ECS |
| **Infrastructure-as-Code** | Terraform | 1.5+ | Declarative; cloud-agnostic; version control | CloudFormation, Ansible, Pulumi |
| **Package Manager (Config)** | Helm | 3.x | Kubernetes templates; package management | Kustomize, Operator |
| **CI/CD** | GitHub Actions | Native | Integrated with GitHub; free for public repos | GitLab CI, Jenkins, CircleCI |
| **Monitoring (Metrics)** | Prometheus | Latest | Time-series; PromQL; integrates with Grafana | Datadog, New Relic, InfluxDB |
| **Monitoring (Logs)** | ELK Stack (Elasticsearch + Logstash + Kibana) | Latest | Full-text search logs; flexible querying | Datadog, Splunk, Sumo Logic, Loki |
| **Monitoring (Errors)** | Sentry | Latest | Exception tracking; source maps; alerts | Rollbar, Bugsnag, LogRocket |
| **Monitoring (Tracing)** | Jaeger | Latest | Distributed tracing; microservices debugging | Zipkin, Datadog, New Relic |
| **Monitoring (Dashboard)** | Grafana | Latest | Dashboard visualization; alerts; integrates with Prometheus | Kibana (for logs), Datadog |
| **API Documentation** | OpenAPI/Swagger | 3.0 | Standard format; code generation; interactive docs | AsyncAPI (for events), Blueprint |
| **Secrets Management** | HashiCorp Vault | 1.x | Centralized; audit log; encryption | AWS Secrets Manager, Google Secret Manager |
| **Database Migration** | Knex.js | 2.x | Query builder + migration tool; JavaScript | Flyway, Liquibase, Alembic |

---

## 2. BACKEND STACK

### Runtime & Framework

**Node.js 18+ with Express.js**

```javascript
// Package.json dependencies (backend)
{
  "dependencies": {
    "express": "^4.18.0",
    "typescript": "^5.0.0",
    "dotenv": "^16.0.0",
    "pg": "^8.10.0",          // PostgreSQL driver
    "redis": "^4.6.0",         // Redis client
    "joi": "^17.9.0",          // Input validation
    "jsonwebtoken": "^9.0.0",  // JWT tokens
    "bcryptjs": "^2.4.3",      // Password hashing
    "cors": "^2.8.5",          // CORS middleware
    "helmet": "^7.0.0",        // Security headers
    "morgan": "^1.10.0",       // HTTP logging
    "pino": "^8.12.0",         // Structured logging
    "bull": "^4.11.0"          // Job queue (Redis-backed)
  },
  "devDependencies": {
    "jest": "^29.5.0",
    "supertest": "^6.3.0",
    "@types/node": "^20.0.0",
    "@types/express": "^4.17.0"
  }
}
```

**Why Express.js?**
- ✅ Lightweight (17KB); minimal abstraction
- ✅ Middleware ecosystem (auth, logging, CORS, validation)
- ✅ TypeScript support mature
- ✅ Excellent for microservices (future splitting)
- ❌ Less opinionated than NestJS (need discipline)
- ❌ Less batteries-included than Fastify

**Alternative Considered**: NestJS
- Pro: Highly opinionated; built-in dependency injection
- Con: Larger bundle; steeper learning curve; over-engineered for MVP
- Decision: Express for MVP simplicity; refactor to NestJS if scaling microservices

---

### Database

**PostgreSQL 14+**

**Why PostgreSQL?**
- ✅ ACID transactions (critical for financial-grade audit logs)
- ✅ JSON/JSONB support (flexible schema for asset metadata)
- ✅ Window functions (efficient KPI calculations)
- ✅ Multi-tenancy support (row-level security, schemas)
- ✅ Full-text search built-in (MVP search)
- ✅ Proven at massive scale (Heroku, Shopify, others)
- ✅ Open source (no licensing costs)
- ❌ Scaling writes requires sharding (not needed until Phase 3)
- ❌ Not ideal for unstructured data (but we're structured)

**Alternative Considered**: MongoDB
- Pro: Schema flexibility; horizontal scaling
- Con: No ACID transactions (Phase 1); eventual consistency risks; doesn't fit our model
- Decision: PostgreSQL; JSON columns provide flexibility without sacrificing consistency

**Setup**:
```bash
# Local PostgreSQL (Docker)
docker run --name fleet-db \
  -e POSTGRES_DB=fleet_readiness \
  -e POSTGRES_USER=fleet_user \
  -e POSTGRES_PASSWORD=fleet_password \
  -p 5432:5432 \
  -d postgres:14

# Or via docker-compose.yml (included in project)
docker-compose up -d postgres
```

---

### Caching

**Redis 7.x**

**Use Cases**:
- [ ] Session storage (JWT tokens, user sessions)
- [ ] Work queue (Bull job queue)
- [ ] Dashboard metrics cache (5-10 min TTL)
- [ ] Rate limiting (anti-abuse)
- [ ] Pub/Sub for real-time notifications

**Why Redis?**
- ✅ In-memory (fast reads/writes)
- ✅ Pub/Sub (real-time events)
- ✅ Key expiration (automatic TTL)
- ✅ Data structures (sorted sets for leaderboards, lists for queues)
- ✅ Cluster support (horizontal scaling Phase 2)
- ❌ Not persistent by default (need RDB/AOF)
- ❌ Not suitable for large dataset (fits in RAM)

**Config**:
```yaml
# docker-compose.yml
redis:
  image: redis:7
  ports:
    - "6379:6379"
  volumes:
    - redis_data:/data
  command: redis-server --appendonly yes  # AOF persistence
```

---

### Message Queue

**RabbitMQ 3.x (Phase 1), Kafka Phase 3**

**Why RabbitMQ for MVP?**
- ✅ Simpler than Kafka (good for MVP)
- ✅ Reliable delivery (acknowledgments)
- ✅ Routing (direct, topic, fanout exchanges)
- ✅ Easy to set up and operate
- ❌ Not ideal for event sourcing (less efficient at scale)
- ❌ Memory overhead (vs. Kafka's disk-based)

**Use Cases**:
- [ ] Work order state changes → notifications
- [ ] Work order completed → inventory deduction
- [ ] Maintenance case closed → dashboard update
- [ ] Defect reported → audit log + notification

**Config**:
```yaml
# docker-compose.yml
rabbitmq:
  image: rabbitmq:3-management
  ports:
    - "5672:5672"   # AMQP
    - "15672:15672" # Management UI
  environment:
    RABBITMQ_DEFAULT_USER: guest
    RABBITMQ_DEFAULT_PASS: guest
```

---

### Object Storage

**S3-compatible (AWS S3 or MinIO)**

**Use Cases**:
- [ ] Document storage (manuals, photos, attachments)
- [ ] Audit log backups (immutable, cold storage after 1 year)
- [ ] User-uploaded files (photos of defects/repairs)

**Config**:
```javascript
// src/config/s3.ts
const s3 = new AWS.S3({
  accessKeyId: process.env.AWS_ACCESS_KEY_ID,
  secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
  region: process.env.AWS_REGION || 'us-east-1',
  // Or for MinIO:
  endpoint: process.env.MINIO_ENDPOINT,
  s3ForcePathStyle: true,
  signatureVersion: 'v4'
});
```

---

## 3. WEB FRONTEND STACK

### Framework

**React 18 + Next.js 13**

**Why Next.js?**
- ✅ SSR (Server-Side Rendering) for SEO
- ✅ API routes (backend endpoints from same codebase, if needed)
- ✅ Built-in TypeScript support
- ✅ Automatic code splitting (smaller bundles)
- ✅ Image optimization
- ✅ Vercel deployments (1-click)
- ❌ Slightly heavier than vanilla React
- ❌ Learning curve for file-based routing

**Setup**:
```bash
npx create-next-app@latest web \
  --typescript \
  --tailwind \
  --eslint \
  --git
```

---

### Styling

**Tailwind CSS 3**

**Why Tailwind?**
- ✅ Utility-first (rapid development)
- ✅ Small production bundle (tree-shaking)
- ✅ Consistent design tokens (colors, spacing, etc.)
- ✅ Built-in dark mode support
- ✅ Responsive design (mobile-first)
- ❌ HTML cluttered with classes (mitigated by components)
- ❌ Learning curve for non-CSS developers

**Config**:
```javascript
// tailwind.config.js
module.exports = {
  content: [
    './src/**/*.{js,ts,jsx,tsx}',
  ],
  theme: {
    extend: {
      colors: {
        'brand-primary': '#2563eb',
        'status-ready': '#10b981',   // green
        'status-caution': '#f59e0b', // yellow
        'status-down': '#ef4444',    // red
      }
    }
  },
  plugins: []
};
```

---

### State Management

**TanStack Query (React Query) 4 + Zustand**

**Why TanStack Query?**
- ✅ Server state management (cache, sync)
- ✅ Automatic refetching (staleness, intervals)
- ✅ Optimistic updates (feel snappy)
- ✅ Background refetching
- ✅ Reduced Redux boilerplate
- ❌ Learning curve (different paradigm)

**Why Zustand for client state?**
- ✅ Lightweight (3KB)
- ✅ Simple API (no Redux actions/reducers)
- ✅ TypeScript-friendly
- ❌ Smaller ecosystem than Redux

**Example Usage**:
```typescript
// src/store/userStore.ts (Zustand)
import { create } from 'zustand';

interface UserStore {
  user: User | null;
  setUser: (user: User | null) => void;
}

export const useUserStore = create<UserStore>((set) => ({
  user: null,
  setUser: (user) => set({ user }),
}));

// src/services/api.ts (TanStack Query)
import { useQuery } from '@tanstack/react-query';

export const useAssets = () => {
  return useQuery(['assets'], () =>
    fetch('/api/v1/assets').then(r => r.json()),
    { staleTime: 1000 * 60 * 5 } // 5 min cache
  );
};
```

---

### Component Library

**Headless UI + shadcn/ui (starting from scratch)**

**Why Headless Approach?**
- ✅ Full control over styling (Tailwind)
- ✅ Accessible by default (Headless UI components)
- ✅ Small bundle size
- ✅ Easy customization
- ❌ More component building required
- ❌ Less pre-built widgets than Material-UI

**Alternative Considered**: Material-UI
- Pro: Comprehensive component library
- Con: Larger bundle; opinionated styling; overkill for MVP
- Decision: Headless + Tailwind for MVP simplicity; Material-UI if heavy component library needed later

---

## 4. MOBILE STACK

### Framework

**React Native + Expo**

**Why React Native + Expo?**
- ✅ Code reuse (70% of React web code)
- ✅ Single codebase (iOS + Android)
- ✅ Managed service (Expo handles build complexity)
- ✅ OTA updates (update without app store)
- ✅ Easy testing (Expo Go app for quick iteration)
- ❌ Performance slightly lower than native (acceptable)
- ❌ Platform-specific code still needed for some features

**Alternative Considered**: Flutter
- Pro: Superior performance; growing ecosystem
- Con: Different language (Dart); no code reuse with React; steeper learning curve
- Decision: React Native for code reuse; Flutter if performance unacceptable

---

### Local Storage

**WatermelonDB**

**Why WatermelonDB?**
- ✅ SQLite under the hood (reliable)
- ✅ Reactive (subscribes to changes)
- ✅ CRDT-ready (conflict-free merging for Phase 2+)
- ✅ Works offline; syncs when online
- ✅ React hooks support
- ❌ Less mature than Realm
- ❌ Learning curve (different API)

**Alternative Considered**: Realm
- Pro: Mature; official React Native support
- Con: Licensing change (MongoDB); CRDT support weaker
- Decision: WatermelonDB for CRDT foundation (sync conflicts inevitable)

**Setup**:
```typescript
// src/database/schema.ts
import { tableSchema } from '@nozbe/watermelondb';

export const workOrdersSchema = tableSchema({
  name: 'work_orders',
  columns: [
    { name: 'id', type: 'string', isIndexed: true },
    { name: 'asset_id', type: 'string', isIndexed: true },
    { name: 'status', type: 'string' },
    { name: 'title', type: 'string' },
    { name: 'assigned_to', type: 'string' },
    { name: 'created_at', type: 'number' },
    { name: 'synced_at', type: 'number' }
  ]
});
```

---

### Navigation

**React Navigation 6**

**Why React Navigation?**
- ✅ Community standard for React Native
- ✅ Native-like performance
- ✅ TypeScript support
- ✅ Deep linking support
- ✅ Extensive documentation

**Structure**:
```typescript
// src/navigation/RootNavigator.tsx
export const RootNavigator = () => {
  const { isLoading, isSignout, user } = useAuth();

  return (
    <NavigationContainer>
      {isLoading ? (
        <SplashScreen />
      ) : isSignout || !user ? (
        <AuthStack />
      ) : (
        <AppStack />
      )}
    </NavigationContainer>
  );
};
```

---

## 5. TESTING STACK

### Backend Testing

**Jest + Supertest**

```json
{
  "devDependencies": {
    "jest": "^29.5.0",
    "supertest": "^6.3.0",
    "@types/jest": "^29.5.0"
  },
  "scripts": {
    "test": "jest",
    "test:watch": "jest --watch",
    "test:coverage": "jest --coverage"
  }
}
```

**Example Test**:
```typescript
// src/services/__tests__/asset.service.test.ts
describe('AssetService', () => {
  it('should create an asset', async () => {
    const asset = await AssetService.create({
      asset_code: 'DRONE-001',
      manufacturer: 'DJI',
      model_number: 'Phantom 4',
      asset_type: 'drone'
    });
    
    expect(asset).toHaveProperty('id');
    expect(asset.asset_code).toBe('DRONE-001');
  });
});

// src/routes/__tests__/assets.route.test.ts
describe('POST /api/v1/assets', () => {
  it('should create asset via API', async () => {
    const res = await request(app)
      .post('/api/v1/assets')
      .set('Authorization', `Bearer ${token}`)
      .send({
        asset_code: 'DRONE-002',
        manufacturer: 'DJI'
      });
    
    expect(res.statusCode).toBe(201);
    expect(res.body.data).toHaveProperty('id');
  });
});
```

---

### Frontend Testing

**Jest + React Testing Library**

```json
{
  "devDependencies": {
    "jest": "^29.5.0",
    "@testing-library/react": "^14.0.0",
    "@testing-library/jest-dom": "^5.16.0",
    "@testing-library/user-event": "^14.4.0"
  }
}
```

**Example Test**:
```typescript
// src/components/__tests__/AssetCard.test.tsx
import { render, screen } from '@testing-library/react';
import { AssetCard } from '../AssetCard';

describe('AssetCard', () => {
  it('should render asset info', () => {
    const asset = {
      id: '1',
      asset_code: 'DRONE-001',
      name: 'Phantom 4',
      status: 'active',
      readiness: 'green'
    };
    
    render(<AssetCard asset={asset} />);
    
    expect(screen.getByText('DRONE-001')).toBeInTheDocument();
    expect(screen.getByText('Phantom 4')).toBeInTheDocument();
  });
});
```

---

### E2E Testing

**Cypress**

```json
{
  "devDependencies": {
    "cypress": "^13.0.0"
  },
  "scripts": {
    "test:e2e": "cypress open",
    "test:e2e:run": "cypress run"
  }
}
```

**Example Test**:
```typescript
// cypress/e2e/workflows.cy.ts
describe('Defect to Resolution Workflow', () => {
  beforeEach(() => {
    cy.login('manager@company.com', 'password');
  });

  it('should complete full workflow: report defect → create case → assign → complete', () => {
    // Navigate to defects
    cy.visit('/defects');
    
    // Create defect
    cy.get('[data-testid=btn-new-defect]').click();
    cy.get('[name=description]').type('Battery not charging');
    cy.get('[name=severity]').select('high');
    cy.get('[data-testid=btn-submit]').click();
    
    // Verify case created
    cy.contains('Case created successfully').should('be.visible');
    
    // Assign to technician
    cy.get('[data-testid=btn-assign]').click();
    cy.get('[name=technician_id]').select('tech-001');
    cy.get('[data-testid=btn-assign-confirm]').click();
    
    // Verify notification
    cy.contains('Work order assigned').should('be.visible');
  });
});
```

---

## 6. DEVOPS & DEPLOYMENT

### Containerization

**Docker**

```dockerfile
# Dockerfile.backend
FROM node:18-alpine

WORKDIR /app

COPY package*.json ./
RUN npm ci --only=production

COPY dist ./dist
COPY src ./src

EXPOSE 3000

CMD ["node", "dist/index.js"]
```

```dockerfile
# Dockerfile.web
FROM node:18-alpine as builder

WORKDIR /app
COPY package*.json ./
RUN npm ci

COPY . .
RUN npm run build

FROM node:18-alpine

WORKDIR /app
COPY --from=builder /app/.next ./.next
COPY --from=builder /app/public ./public
COPY --from=builder /app/package*.json ./

RUN npm ci --only=production

EXPOSE 3000

CMD ["npm", "start"]
```

---

### Orchestration

**Kubernetes 1.27+**

```yaml
# k8s/backend-deployment.yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: fleet-readiness-backend
spec:
  replicas: 3
  selector:
    matchLabels:
      app: backend
  template:
    metadata:
      labels:
        app: backend
    spec:
      containers:
      - name: backend
        image: fleet-readiness-backend:latest
        ports:
        - containerPort: 3000
        env:
        - name: DATABASE_URL
          valueFrom:
            secretKeyRef:
              name: app-secrets
              key: database-url
        - name: REDIS_URL
          valueFrom:
            secretKeyRef:
              name: app-secrets
              key: redis-url
        resources:
          requests:
            cpu: "250m"
            memory: "512Mi"
          limits:
            cpu: "500m"
            memory: "1Gi"
```

---

### CI/CD

**GitHub Actions**

```yaml
# .github/workflows/test.yml
name: Test

on: [push, pull_request]

jobs:
  test:
    runs-on: ubuntu-latest
    services:
      postgres:
        image: postgres:14
        env:
          POSTGRES_DB: fleet_test
          POSTGRES_PASSWORD: password
        options: >-
          --health-cmd pg_isready
          --health-interval 10s
          --health-timeout 5s
          --health-retries 5
        ports:
          - 5432:5432

    steps:
    - uses: actions/checkout@v3
    
    - uses: actions/setup-node@v3
      with:
        node-version: 18
        cache: 'npm'
    
    - run: npm install
    - run: npm run build
    - run: npm run test:backend
    - run: npm run test:web
    - run: npm run test:e2e
    
    - uses: codecov/codecov-action@v3
      with:
        files: ./coverage/coverage-final.json
```

---

### Infrastructure-as-Code

**Terraform**

```hcl
# infrastructure/terraform/main.tf
terraform {
  required_version = ">= 1.5"
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.0"
    }
  }
}

provider "aws" {
  region = var.aws_region
}

# EKS Cluster
module "eks" {
  source = "terraform-aws-modules/eks/aws"
  version = "~> 19.0"

  cluster_name    = "fleet-readiness"
  cluster_version = "1.27"
  cluster_endpoint_private_access = true
  cluster_endpoint_public_access  = true

  vpc_id     = module.vpc.vpc_id
  subnet_ids = module.vpc.private_subnets

  eks_managed_node_group_defaults = {
    instance_types = ["t3.medium"]
  }

  eks_managed_node_groups = {
    general = {
      name = "general"
      
      instance_types = ["t3.medium"]
      capacity_type  = "ON_DEMAND"
      
      scaling_config = {
        desired_size = 3
        max_size     = 10
        min_size     = 1
      }
    }
  }
}

# RDS PostgreSQL
module "rds" {
  source = "terraform-aws-modules/rds/aws"
  version = "~> 5.0"

  identifier = "fleet-readiness-db"

  engine               = "postgres"
  engine_version       = "14.7"
  family               = "postgres14"
  major_engine_version = "14"
  instance_class       = "db.t3.medium"

  allocated_storage     = 100
  max_allocated_storage = 1000

  db_name  = "fleet_readiness"
  username = "fleetuser"
  password = random_password.rds_password.result

  publicly_accessible = false
  vpc_security_group_ids = [aws_security_group.rds.id]
  db_subnet_group_name   = module.vpc.database_subnet_group

  backup_retention_period = 30
  backup_window = "03:00-04:00"
  maintenance_window = "mon:04:00-mon:05:00"

  skip_final_snapshot = false
  final_snapshot_identifier = "fleet-readiness-db-final-snapshot"
}

# ElastiCache Redis
resource "aws_elasticache_cluster" "redis" {
  cluster_id           = "fleet-readiness-redis"
  engine               = "redis"
  node_type            = "cache.t3.micro"
  num_cache_nodes      = 1
  parameter_group_name = "default.redis7"
  engine_version       = "7.0"
  port                 = 6379
  apply_immediately    = true

  security_group_ids = [aws_security_group.redis.id]
  subnet_group_name  = aws_elasticache_subnet_group.redis.name
}
```

---

## 7. MONITORING & OBSERVABILITY

### Metrics (Prometheus)

```yaml
# prometheus.yml
global:
  scrape_interval: 15s
  evaluation_interval: 15s

scrape_configs:
  - job_name: 'backend'
    static_configs:
      - targets: ['localhost:3000']
    metrics_path: '/metrics'

  - job_name: 'postgres'
    static_configs:
      - targets: ['localhost:9187']
```

**Key Metrics to Track**:
- Request latency (histogram)
- Request count (counter)
- Error rate (rate)
- Database query time (histogram)
- Cache hit ratio (gauge)
- Active connections (gauge)

---

### Logs (ELK Stack)

```yaml
# docker-compose.yml excerpt
elasticsearch:
  image: docker.elastic.co/elasticsearch/elasticsearch:8.0.0
  environment:
    - discovery.type=single-node
    - xpack.security.enabled=false
  ports:
    - "9200:9200"

logstash:
  image: docker.elastic.co/logstash/logstash:8.0.0
  volumes:
    - ./logstash.conf:/usr/share/logstash/pipeline/logstash.conf
  ports:
    - "5000:5000"

kibana:
  image: docker.elastic.co/kibana/kibana:8.0.0
  ports:
    - "5601:5601"
  environment:
    - ELASTICSEARCH_HOSTS=http://elasticsearch:9200
```

---

### Error Tracking (Sentry)

```typescript
// src/config/sentry.ts
import * as Sentry from "@sentry/node";

Sentry.init({
  dsn: process.env.SENTRY_DSN,
  environment: process.env.NODE_ENV,
  tracesSampleRate: 1.0,
});

// Use in error middleware
app.use(Sentry.Handlers.errorHandler());
```

---

## 8. DEPENDENCY VERSIONS & MANAGEMENT

### Root package.json (Monorepo)

```json
{
  "name": "fleet-readiness-platform",
  "version": "1.0.0",
  "workspaces": [
    "backend",
    "web",
    "mobile"
  ],
  "scripts": {
    "dev": "npm run dev --workspaces",
    "build": "npm run build --workspaces",
    "test": "npm run test --workspaces",
    "lint": "npm run lint --workspaces",
    "db:migrate": "cd backend && npm run db:migrate",
    "db:seed": "cd backend && npm run db:seed"
  },
  "devDependencies": {
    "turbo": "^1.9.0"
  }
}
```

### Version Pinning Strategy
- **Major versions**: Pin to major (e.g., `^18.0.0` for Node 18.x)
- **Minor/Patch**: Allow updates (e.g., `^18.2.0` allows 18.2.x, 18.3.x)
- **Critical dependencies**: Pin exact version in production (database drivers, auth libs)
- **Dev dependencies**: More flexible (testing, linting tools)

---

## 9. TECHNOLOGY DECISIONS RATIONALE

### Why This Stack?

1. **Familiar to team**: JavaScript ecosystem; matches user's existing React/Node expertise
2. **Production-proven**: All technologies used by major companies (Netflix, Uber, Airbnb)
3. **Cost-effective**: Open source; no licensing costs; managed services available
4. **Scalable**: Horizontal scaling built in; multi-tenancy supported
5. **Developer-friendly**: Good tooling, large communities, excellent documentation
6. **Rapid development**: Rapid prototyping; lots of libraries; fast iteration

### What We're **NOT** Doing

- ❌ Java/Spring Boot: Overkill for MVP; slower development
- ❌ Python/Django: Great for data science; harder to scale web UI
- ❌ Go: Fast but unfamiliar to team; less web ecosystem
- ❌ Microservices from day 1: Monolith-first (split later if needed)
- ❌ Serverless: Cold starts unacceptable; persistent connections needed
- ❌ GraphQL: REST sufficient for MVP; GraphQL adds complexity

---

## 10. LOCAL DEVELOPMENT SETUP

### Prerequisites
- Node.js 18+
- npm 9+
- Docker & Docker Compose
- Git
- VS Code (recommended)

### One-Command Setup

```bash
# Clone repo
git clone https://github.com/yourusername/fleet-readiness-platform
cd fleet-readiness-platform

# Install dependencies (all workspaces)
npm install

# Start Docker services (PostgreSQL, Redis, RabbitMQ)
docker-compose up -d

# Run database migrations
npm run db:migrate

# Seed test data
npm run db:seed

# Start all dev servers
npm run dev
# Terminal output:
# Backend: http://localhost:3000
# Web: http://localhost:3001
# Mobile: Ready for Expo
```

---

## 11. PRODUCTION DEPLOYMENT CHECKLIST

- [ ] Environment variables configured (secrets)
- [ ] Database backups scheduled (daily)
- [ ] Monitoring alerts set up (Prometheus + Grafana)
- [ ] Error tracking enabled (Sentry)
- [ ] CI/CD pipeline tested (GitHub Actions)
- [ ] Docker images pushed to registry (ECR/Docker Hub)
- [ ] Kubernetes manifests reviewed
- [ ] Ingress controller set up (for HTTPS)
- [ ] SSL certificates configured (Let's Encrypt)
- [ ] Database connection pooling configured (PgBouncer)
- [ ] Redis cluster set up (if needed)
- [ ] Terraform state secured (S3 backend)
- [ ] Security audit completed
- [ ] Disaster recovery tested (RTO/RPO validated)

---

**Document Owner**: Tech Lead  
**Last Review**: July 2026  
**Next Review**: Quarterly (update versions, deprecation notices)
