# Phase 7: Routing & Network Analysis
## Lesson 7.2: Graph Routing Algorithms (Dijkstra, A-Star, Contraction Hierarchies)

---

### 1. Concept

Spatial pathfinding calculates the shortest or fastest route between two nodes on a network graph. Running raw search algorithms (like Dijkstra's) directly on a global road network is too slow for production because the algorithm expands its search radially in all directions, scanning millions of irrelevant edges.

To solve this, routing engines use **Heuristics** (A-Star) and **Graph Preprocessing Techniques** (Contraction Hierarchies) to restrict the search space, reducing query times from seconds to microseconds.

---

### 2. Architecture

The following diagram maps the query search spaces across different routing algorithms:

```
    [1. Dijkstra: Radial Scan]           [2. A-Star: Directed Search]           [3. Contraction Hierarchies]
         
          o - - - - o                         o - - - - o                         \       /
        /           \                       /           \                         \     /  (Upward Search)
       /    Search   \                     /             \                         \   /
      o   (Radial)    o                   o   Search ->   o                         o (Intersection)
       \   Radius    /                     \             /                         /   \
        \           /                       \           /                         /     \  (Downward Search)
          o - - - - o                         o - - - - o                        /       \
```

---

### 3. Real World Example

If you want to navigate from **San Francisco** to **New York**:
*   **Dijkstra**: Evaluates roads in all directions, scanning streets in Seattle, Los Angeles, and Chicago before ever finding New York, wasting CPU resources.
*   **A* (A-Star)**: Uses a distance heuristic to prioritize streets running East toward New York, significantly reducing the searched nodes.
*   **Contraction Hierarchies**: Pre-calculates transit highway shortcuts. The search travels "upward" from San Francisco to national highways, crosses the country on shortcuts, and travels "downward" into local New York streets, bypassing millions of local residential side streets entirely.

---

### 4. Why It Exists

A raw planet road network contains over 1 billion intersection nodes and edges.
*   **Time Complexity**: Dijkstra's algorithm running on a heap priority queue has a complexity of $\mathcal{O}(|E| + |V| \log |V|)$. For a global network, this requires billions of operations.
*   **Latency constraint**: Interactive maps and API callers require responses within 50 milliseconds. Indexing shortcuts and cells reduces the search space graph size by over 99.9%, enabling near-instantaneous returns.

---

### 5. How It Works

#### 1. Dijkstra's Algorithm
The foundation of pathfinding. It maintains a priority queue of unvisited nodes sorted by cumulative travel cost. It extracts the cheapest node, relaxes its outgoing edges, and updates adjacent weights until the target node is reached.

#### 2. A* (A-Star) Algorithm
Introduces a heuristic function $h(n)$ estimating the cost from node $n$ to the target (e.g. straight-line distance).
*   *Priority cost*: $f(n) = g(n) + h(n)$ (where $g(n)$ is the actual cost from start to $n$).
*   *Behavior*: Directs the search sweep toward the target coordinate.

#### 3. Contraction Hierarchies (CH)
A preprocessing method that simplifies the graph:
1.  **Node Ordering**: Every node is assigned an importance level based on edge counts.
2.  **Contraction**: Nodes are removed one by one from least to most important. When a node is removed, a **Shortcut Edge** is created between its neighbors if the removed node was on the shortest path between them.
3.  **Bi-directional Query**: During query time, a forward search travels only from less important to more important nodes, and a backward search from the target travels similarly. They meet at the most important intersection node, traversing only a few hundred shortcut edges.

---

### 6. Code Example

Here is a TypeScript implementation of a priority queue relaxation step inside a Dijkstra pathfinder search:

```typescript
export interface GraphNode {
  id: string;
  edges: { target: string; cost: number }[];
}

export function dijkstraStep(
  queue: { id: string; cost: number }[],
  distances: Record<string, number>,
  parents: Record<string, string>,
  graph: Record<string, GraphNode>
): void {
  if (queue.length === 0) return;

  // Extract the node with the lowest cost
  queue.sort((a, b) => a.cost - b.cost);
  const current = queue.shift()!;

  const node = graph[current.id];
  if (!node) return;

  // Relax adjacent edges
  for (const edge of node.edges) {
    const newCost = distances[current.id] + edge.cost;
    
    if (distances[edge.target] === undefined || newCost < distances[edge.target]) {
      distances[edge.target] = newCost;
      parents[edge.target] = current.id;
      queue.push({ id: edge.target, cost: newCost });
    }
  }
}
```

---

### 7. Folder Structure

```
packages/
└── core-gis-math/
    ├── src/
    │   └── distance.ts       # Straight-line distance heuristics helpers
    └── tests/
        └── distance.test.ts
```

---

### 8. Best Practices

*   **Admissible Heuristics**: When using A*, the heuristic function $h(n)$ must be **admissible** (it must never overestimate the actual cost to the target). If your cost represents travel time, the heuristic must assume maximum speed limits on a straight line. Overestimating leads to sub-optimal routing paths.
*   **Graph Simplification**: Prior to running CH preprocessing, strip out dead-end streets (cul-de-sacs) and contract linear node chains (where nodes only connect to one incoming and one outgoing road segment) to minimize shortcut allocations.

---

### 9. Common Mistakes

1.  **Negative Cost Weights**: Using algorithms like Dijkstra or A* on graphs containing negative edge weights (which could represent tolls or ferry cost offsets). Dijkstra assumes that adding edges only increases cost. For negative weights, you must use **Bellman-Ford**.
2.  **Memory Bloat on Preprocessing**: Keeping temporary search trees in memory during global planet contraction. Contraction must be executed out-of-core or partitioned to prevent memory exhaustion crashes.

---

### 10. Performance Tips

*   **A* Bidirectional Search**: Combine A* with bidirectional search. Running two simultaneous searches (one forward from start, one backward from target) reduces the searched area from a single large circle to two smaller overlapping circles, cutting computational overhead by 50%.

---

### 11. Interview Questions

1.  **Why must the heuristic function in A-Star be admissible?**
    *   *Answer*: An admissible heuristic never overestimates the cost to the target. If the heuristic overestimates, the algorithm might assume a valid short path is longer than it actually is, causing it to skip relaxing that path and return a sub-optimal route.
2.  **How do Contraction Hierarchies speed up routing queries?**
    *   *Answer*: Contraction Hierarchies pre-calculate shortcut edges between important nodes (like highways) and order all nodes by topological importance. During query execution, a bidirectional search is performed, traveling only "upward" to nodes of higher importance. This bypasses millions of local residential streets, restricting the search space to a tiny subset of transit highways.

---

### 12. Principal Engineer Notes

At enterprise scale, graph edges are enriched with **Traffic cost factors**.
Speed values are updated in real-time by reading vehicle telemetry feeds. Modern routing engines run a background job that customizes the cost profiles of graph partitions every 2-5 minutes using MLD customizers, updating routing decisions globally without interrupting search workers.

---

### 13. Homework

1.  **Heuristic validation**: Prove why the straight-line distance calculated using the Great-Circle distance formula is an admissible heuristic for routing time.
2.  **Algorithm implementation**: Write a mock graph and manually walk through the node contraction steps.

---

### 14. Mini Project

Build a React visualization that draws a 2D grid, lets users place wall barriers, and executes the A-Star search algorithm step-by-step, showing the search space expansion.
