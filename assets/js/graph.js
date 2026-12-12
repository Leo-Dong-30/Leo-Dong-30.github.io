import {escapeHtml} from './shared.js';

export function initGraphView(articles, semanticLinks) {
    let autoShowTimer, isUserInteracting = false;
    const loadingElement = document.getElementById('graph-loading');
    if(loadingElement) loadingElement.style.display = 'none';

    const container = document.getElementById('d3-container');
    if(!container) return;

    const width = container.clientWidth;
    const height = container.clientHeight;

    // 清除可能存在的旧 SVG
    d3.select("#d3-container").select("svg").remove();

    const nodes = articles.map(a => ({
        ...a,
        id: a.file,
        group: (a.tags?.[0] || 'Misc')
    }));    //创建节点

    // 直接使用传入的语义连线，不再在前端循环计算
    const links = semanticLinks.map(l => ({...l}));

    const svg = d3.select("#d3-container").append("svg")
        .attr("width", "100%").attr("height", "100%")
        .attr("viewBox", [0, 0, width, height]);

    const color = d3.scaleOrdinal().range(["#a3a3a3", "#737373","#d4d4d4", "#525252"]);
    const getRadius = d => Math.sqrt(d.char_count || 400) / 10 + 5; //计算半径

    const simulation = d3.forceSimulation(nodes)
        .force("link", d3.forceLink(links)
            .id(d => d.id)
            .distance(d => 180 - (d.weight || 0.5) * 150) // 相似度越高，距离越短
        )
        .force("charge", d3.forceManyBody().strength(-350)) //排斥力，拉远
        .force("collide", d3.forceCollide(d => getRadius(d) + 8)) //碰撞力，不重叠
        .force("center", d3.forceCenter(width / 2, height / 2)) //向心力
        .force("x", d3.forceX(width / 2).strength(0.06))
        .force("y", d3.forceY(height / 2).strength(0.06));

    const link = svg.append("g")
        .attr("stroke", "var(--text-secondary)")
        .attr("stroke-opacity", 0.2)
        .selectAll("line")
        .data(links)
        .join("line")
        .attr("stroke-width", d => (d.weight || 0.5) * 10); // 权重越高线越粗
    link.append("title")
        .text(d => `相关度: ${Math.round(d.weight * 100)}%`);

    const node = svg.append("g")
        .selectAll("circle").data(nodes).join("circle")
        .attr("class", "graph-node")
        .attr("r", d => getRadius(d))
        .attr("fill", d => color(d.group))
        .attr("stroke", "#fff").attr("stroke-width", 1.5)
        .attr("cursor", "pointer")
        .call(drag(simulation));

    node.on("click", (event, d) => {
        window.location.href = `Reading.html?file=${encodeURIComponent(d.file)}`;
    });

    node.on("mouseover", function(event, d) {
        isUserInteracting = true;
        showPopover(event.clientX, event.clientY, d, d3.select(this));
    }).on("mouseout", function(event, d) {
        isUserInteracting = false;
        hidePopover(d3.select(this), d);
    });

    simulation.on("tick", () => {
        link.attr("x1", d => d.source.x).attr("y1", d => d.source.y)
            .attr("x2", d => d.target.x).attr("y2", d => d.target.y);
        node.attr("cx", d => d.x).attr("cy", d => d.y);
    });

    function drag(simulation) {
        function dragstarted(event) {
            isUserInteracting = true;
            if (!event.active) simulation.alphaTarget(0.3).restart();
            event.subject.fx = event.subject.x; event.subject.fy = event.subject.y;
        }
        function dragged(event) { event.subject.fx = event.x; event.subject.fy = event.y; }
        function dragended(event) {
            isUserInteracting = false;
            if (!event.active) simulation.alphaTarget(0);
            event.subject.fx = null; event.subject.fy = null;
        }
        return d3.drag().on("start", dragstarted).on("drag", dragged).on("end", dragended);
    }

    function showPopover(clientX, clientY, d, d3Node) {
        const currentR = getRadius(d);
        d3Node.transition().duration(400).ease(d3.easeBackOut)
            .attr("r", currentR + 6)
            .attr("fill", "#002FA7")
            .attr("stroke", "#002FA7")
            .attr("stroke-opacity", 1.6)
            .attr("stroke-width", 8);

        const popover = document.getElementById('graphPopover');
        popover.className = 'graph-popover visible';
        const tagsHtml = (d.tags || []).map(tag => `<span class="popover-tag">${tag}</span>`).join(' ');

        popover.innerHTML = `
            <div class="popover-meta">
                <span class="popover-tags-container">${tagsHtml}</span>
                <span>${d.date}</span>
            </div>
            <h3 class="popover-title">${escapeHtml(d.title)}</h3>
            <div class="popover-excerpt">${escapeHtml(d.excerpt) || '探索更多宇宙细节...'}</div>
        `;

        let left = clientX + 20;
        let top = clientY - 20;
        if (left + 320 > window.innerWidth) left = clientX - 320;
        if (top + 200 > window.innerHeight) top = window.innerHeight - 220;

        popover.style.left = left + "px";
        popover.style.top = top + "px";
        popover.style.pointerEvents = "none";
    }

    function hidePopover(d3Node, d) {
        d3Node.transition().duration(400)
            .attr("r", getRadius(d))
            .attr("fill", color(d.group))
            .attr("stroke", "#fff").attr("stroke-width", 1.5).attr("stroke-opacity", 1);
        document.getElementById('graphPopover').className = 'graph-popover';
    }

    function startAutoShow() {
        if (autoShowTimer) clearInterval(autoShowTimer);
        autoShowTimer = setInterval(() => {
            if (isUserInteracting || document.hidden) return;

            const randomIndex = Math.floor(Math.random() * nodes.length);
            const selectedNodeData = nodes[randomIndex];
            const d3Node = svg.selectAll(".graph-node").filter(d => d.id === selectedNodeData.id);

            const svgRect = container.getBoundingClientRect();
            const screenX = selectedNodeData.x + svgRect.left;
            const screenY = selectedNodeData.y + svgRect.top;

            showPopover(screenX, screenY, selectedNodeData, d3Node);

            setTimeout(() => {
                if (!isUserInteracting) hidePopover(d3Node, selectedNodeData);
            }, 3000);

        }, 5000);
    }

    function stopAutoShow() {
        clearInterval(autoShowTimer);
    }

    return {
        start() {
            simulation.alpha(0.3).restart();
            if (nodes.length) startAutoShow();
        },
        stop() {
            simulation.stop();
            stopAutoShow();
            document.getElementById('graphPopover').className = 'graph-popover';
        }
    };
}
