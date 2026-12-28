const positions = [
    [50, 50],
    [22, 22],
    [78, 22],
    [22, 78],
    [78, 78],
];

function createExample(title, concepts, flashcards) {
    return {
        title,

        concepts: concepts.map(([label, description], index) => ({
        id: index === 0 ? "system" : `concept-${index}`,
        label,
        description,
        x: positions[index][0],
        y: positions[index][1],
        })),

        flashcards: flashcards.map(([question, answer]) => ({
        question,
        answer,
        })),
    };
}

const examples = [
    // Python

    createExample(
        "Python fundamentals",
        [
        ["Python", "A general-purpose programming language known for its readable syntax."],
        ["Variables", "Names that refer to objects and values."],
        ["Functions", "Reusable blocks of code that perform specific tasks."],
        ["Lists", "Ordered, mutable collections of objects."],
        ["Classes", "Definitions that describe the properties and behaviour of objects."],
        ],
        [
        ["What is a Python list?", "An ordered, mutable collection of objects."],
        ["What does the def keyword do?", "It defines a function."],
        ["What is a class?", "A definition used to create objects with shared properties and behaviour."],
        ]
    ),

    // JavaScript

    createExample(
        "JavaScript fundamentals",
        [
        ["JavaScript", "A programming language widely used to create interactive web applications."],
        ["Promises", "Objects representing the eventual completion or failure of an asynchronous operation."],
        ["DOM", "A tree representation of a document that JavaScript can interact with."],
        ["Events", "Signals that indicate actions such as clicks or keyboard input."],
        ["Closures", "Functions that retain access to their surrounding lexical environment."],
        ],
        [
        ["What is a Promise?", "An object representing the eventual result of an asynchronous operation."],
        ["What does DOM stand for?", "Document Object Model."],
        ["What is a closure?", "A function combined with access to its lexical environment."],
        ]
    ),

    // Data structures

    createExample(
        "Data structures",
        [
        ["Data structures", "Methods of organising and storing data for efficient operations."],
        ["Arrays", "Indexed collections of elements."],
        ["Stacks", "Collections that follow the last-in, first-out principle."],
        ["Queues", "Collections that typically follow the first-in, first-out principle."],
        ["Trees", "Hierarchical structures composed of connected nodes."],
        ],
        [
        ["What does LIFO stand for?", "Last In, First Out."],
        ["Which data structure follows FIFO?", "A standard queue."],
        ["What is the root of a tree?", "The top-level node from which other nodes descend."],
        ]
    ),

    // Computer networks

    createExample(
        "Computer networks",
        [
        ["Networking", "Communication between connected devices using agreed protocols."],
        ["TCP", "A protocol providing a reliable, ordered byte stream."],
        ["UDP", "A connectionless protocol that sends datagrams without guaranteeing delivery."],
        ["DNS", "A distributed naming system that resolves domain names and other records."],
        ["HTTP", "An application-layer protocol used to exchange web resources."],
        ],
        [
        ["What does DNS stand for?", "Domain Name System."],
        ["Does UDP guarantee packet delivery?", "No. UDP does not guarantee delivery or ordering."],
        ["What is the purpose of HTTP?", "To exchange requests and responses between clients and servers."],
        ]
    ),

    // C programming

    createExample(
        "C programming",
        [
        ["C", "A general-purpose programming language commonly used in systems and embedded development."],
        ["Pointers", "Variables that hold memory addresses."],
        ["Arrays", "Contiguous collections of elements of the same type."],
        ["Structures", "User-defined types that group related data members."],
        ["Memory", "Storage used for program instructions and data."],
        ],
        [
        ["What does a pointer store?", "A memory address."],
        ["What does malloc() do?", "It allocates a block of uninitialised memory, or returns NULL on failure."],
        ["What does free() do?", "It releases dynamically allocated memory."],
        ]
    ),

    // Databases

    createExample(
        "Relational databases",
        [
        ["Databases", "Organised collections of data that can be stored, retrieved and managed."],
        ["Tables", "Structures that represent data using rows and columns."],
        ["Queries", "Requests to retrieve or manipulate data."],
        ["Indexes", "Structures that accelerate data retrieval, with storage and maintenance costs."],
        ["Relationships", "Connections between records, often represented using foreign keys."],
        ],
        [
        ["What is a primary key?", "A column or set of columns that uniquely identifies a row."],
        ["What is SQL?", "Structured Query Language."],
        ["Why are indexes used?", "To improve the performance of data retrieval operations."],
        ]
    ),
];

export function pickLandingExample() {
    const storageKey = "mindly:last-example";

    let previousIndex = -1;

    try {
        previousIndex = Number.parseInt(
        sessionStorage.getItem(storageKey) ?? "-1",
        10
        );
    } catch {
        // Random selection still works without storage.
    }

    const availableIndices = examples
        .map((_, index) => index)
        .filter((index) => index !== previousIndex);

    const randomIndex =
        availableIndices[
        Math.floor(Math.random() * availableIndices.length)
        ];

    try {
        sessionStorage.setItem(storageKey, String(randomIndex));
    } catch {
        // Storage is optional.
    }

    return examples[randomIndex];
}
